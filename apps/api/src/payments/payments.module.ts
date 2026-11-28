import { Global, Module } from '@nestjs/common';
import { env } from '../config';
import { DPaymentsProvider } from './dpayments.provider';
import { MockPaymentProvider } from './mock.provider';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PAYMENT_PROVIDER } from './provider';
import { WalletService } from './wallet.service';

@Global()
@Module({
  controllers: [PaymentsController],
  providers: [
    {
      provide: PAYMENT_PROVIDER,
      useFactory: () => {
        const e = env();
        return e.PAYMENT_PROVIDER === 'dpayments'
          ? new DPaymentsProvider(e.DPAYMENTS_API_URL ?? '', e.DPAYMENTS_API_KEY ?? '', e.DPAYMENTS_WEBHOOK_SECRET ?? '')
          : new MockPaymentProvider();
      },
    },
    PaymentsService,
    WalletService,
  ],
  exports: [PAYMENT_PROVIDER, PaymentsService, WalletService],
})
export class PaymentsModule {}
