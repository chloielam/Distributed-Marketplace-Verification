import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum NotificationDeliveryStatus {
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED',
}

@Entity('notification_deliveries')
export class NotificationDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column()
  eventId: string;

  @Column()
  eventType: string;

  @Index()
  @Column()
  listingId: string;

  @Index()
  @Column()
  sellerId: string;

  @Column({ nullable: true })
  traceId?: string;

  @Column()
  title: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  price: string;

  @Column({ default: 'CAD' })
  currency: string;

  @Column({ default: 0 })
  duplicateCount: number;

  @Column({
    type: 'simple-enum',
    enum: NotificationDeliveryStatus,
    default: NotificationDeliveryStatus.PROCESSED,
  })
  status: NotificationDeliveryStatus;

  @Column({ type: 'text', nullable: true })
  failureReason?: string | null;

  @Column({ type: 'simple-json', nullable: true })
  payload?: Record<string, unknown> | null;

  @Column({ type: 'datetime', nullable: true })
  processedAt?: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
