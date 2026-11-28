import { BadRequestException, Body, Controller, ForbiddenException, HttpCode, Param, Post, Put, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Request } from 'express';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, normalize } from 'node:path';
import { z } from 'zod';
import { env } from '../config';
import { CurrentUser, Public, type AuthUser } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';

const schema = z.object({
  kind: z.enum(['charger', 'dashboard', 'avatar', 'evidence', 'chat']),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
});

export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
const MAX_BYTES = 10 * 1024 * 1024;

function sign(key: string, exp: number) {
  return createHmac('sha256', env().JWT_ACCESS_SECRET).update(`${key}:${exp}`).digest('hex');
}

/**
 * The app uploads photos straight to storage: it asks here for a signed URL,
 * PUTs the file to it, then sends the returned publicUrl with the next API call.
 * With S3 settings, files go to the bucket. Without them, files are kept on the server's disk
 * (UPLOAD_DIR, a Docker volume) and served from /files — fine to start with on one VPS.
 */
@ApiTags('uploads')
@Controller('uploads')
export class UploadsController {
  private client?: S3Client;

  private s3() {
    const e = env();
    if (!e.S3_ACCESS_KEY_ID || !e.S3_SECRET_ACCESS_KEY) return undefined;
    this.client ??= new S3Client({
      region: e.S3_REGION,
      endpoint: e.S3_ENDPOINT || undefined,
      credentials: { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY },
    });
    return this.client;
  }

  @Post('sign')
  async sign(@CurrentUser() u: AuthUser, @Body(new ZodPipe(schema)) b: z.infer<typeof schema>) {
    const e = env();
    const ext = b.contentType.split('/')[1];
    const key = `${b.kind}/${u.id}/${randomUUID()}.${ext}`;
    const s3 = this.s3();
    if (s3) {
      const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: e.S3_BUCKET, Key: key, ContentType: b.contentType }), { expiresIn: 300 });
      return { uploadUrl, publicUrl: `${e.S3_PUBLIC_URL}/${key}`, expiresIn: 300 };
    }
    const exp = Date.now() + 300_000;
    return {
      uploadUrl: `${e.PUBLIC_API_URL}/v1/uploads/local/${encodeURIComponent(key)}?exp=${exp}&sig=${sign(key, exp)}`,
      publicUrl: `${e.PUBLIC_API_URL}/files/${key}`,
      expiresIn: 300,
    };
  }

  /** Receives the file for local storage. The signed URL is the permission, so no sign-in header is needed. */
  @Public()
  @Put('local/:key')
  @HttpCode(200)
  async local(@Param('key') rawKey: string, @Query('exp') exp: string, @Query('sig') sig: string, @Req() req: Request & { rawBody?: Buffer }) {
    const key = decodeURIComponent(rawKey);
    const expected = sign(key, Number(exp));
    if (!sig || sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) || Number(exp) < Date.now()) {
      throw new ForbiddenException('This upload link has expired.');
    }
    if (!/^(charger|dashboard|avatar|evidence|chat)\/[\w-]+\/[\w-]+\.(jpeg|png|webp|heic)$/.test(key)) throw new BadRequestException('Bad file name.');
    const body = Buffer.isBuffer(req.body) ? req.body : req.rawBody;
    if (!body?.length) throw new BadRequestException('No file received.');
    if (body.length > MAX_BYTES) throw new BadRequestException('Photos must be under 10 MB.');
    const path = normalize(join(UPLOAD_DIR, key));
    if (!path.startsWith(normalize(UPLOAD_DIR))) throw new BadRequestException('Bad file name.');
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, body);
    return { ok: true };
  }
}
