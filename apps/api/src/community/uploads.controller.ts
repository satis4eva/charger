import { BadRequestException, Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { env } from '../config';
import { CurrentUser, type AuthUser } from '../common/auth';
import { ZodPipe } from '../common/zod.pipe';

const schema = z.object({
  kind: z.enum(['charger', 'dashboard', 'avatar', 'evidence', 'chat']),
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
});

/**
 * The app uploads photos straight to storage: it asks here for a signed URL,
 * PUTs the file to it, then sends the returned publicUrl with the next API call.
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
    const s3 = this.s3();
    const e = env();
    if (!s3) {
      if (e.NODE_ENV === 'production') throw new BadRequestException('File storage is not set up.');
      // Local development: pretend upload, return a placeholder image.
      return { uploadUrl: null, publicUrl: `https://placehold.co/800x600?text=${b.kind}`, expiresIn: 0 };
    }
    const ext = b.contentType.split('/')[1];
    const key = `${b.kind}/${u.id}/${randomUUID()}.${ext}`;
    const uploadUrl = await getSignedUrl(s3, new PutObjectCommand({ Bucket: e.S3_BUCKET, Key: key, ContentType: b.contentType }), { expiresIn: 300 });
    return { uploadUrl, publicUrl: `${e.S3_PUBLIC_URL}/${key}`, expiresIn: 300 };
  }
}
