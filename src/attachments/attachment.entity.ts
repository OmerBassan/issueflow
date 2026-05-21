import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('attachments')
export class Attachment {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column()
  ticketId: number;

  @Column()
  filename: string;

  @Column()
  contentType: string;

  // Absolute path on disk where the blob lives. Never returned to clients.
  @Column()
  storedPath: string;

  @Column({ type: 'bigint' })
  size: string;

  @CreateDateColumn()
  createdAt: Date;
}
