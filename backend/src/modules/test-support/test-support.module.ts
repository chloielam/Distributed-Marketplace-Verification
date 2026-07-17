import { Module } from '@nestjs/common';
import { UsersCoreModule } from '../users/users-core.module';
import { TestSupportController } from './test-support.controller';

@Module({
  imports: [UsersCoreModule],
  controllers: [TestSupportController],
})
export class TestSupportModule {}
