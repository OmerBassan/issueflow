import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { join } from 'path';
import { Repository } from 'typeorm';
import { TicketsService } from '../tickets/tickets.service';
import { Attachment } from './attachment.entity';

@Injectable()
export class AttachmentsService {
  private readonly logger = new Logger(AttachmentsService.name);
  private readonly storageDir = join(process.cwd(), 'uploads');

  constructor(
    @InjectRepository(Attachment)
    private readonly attachmentRepo: Repository<Attachment>,
    private readonly ticketsService: TicketsService,
  ) {}

  async upload(
    ticketId: number,
    file: Express.Multer.File,
  ): Promise<{
    id: number;
    ticketId: number;
    filename: string;
    contentType: string;
  }> {
    await this.ticketsService.findOne(ticketId);
    await fs.mkdir(this.storageDir, { recursive: true });

    const storedName = `${randomUUID()}.bin`;
    const storedPath = join(this.storageDir, storedName);
    await fs.writeFile(storedPath, file.buffer);

    const attachment = this.attachmentRepo.create({
      ticketId,
      filename: file.originalname,
      contentType: file.mimetype,
      storedPath,
      size: String(file.size),
    });
    const saved = await this.attachmentRepo.save(attachment);
    return {
      id: saved.id,
      ticketId: saved.ticketId,
      filename: saved.filename,
      contentType: saved.contentType,
    };
  }

  async remove(ticketId: number, attachmentId: number): Promise<void> {
    await this.ticketsService.findOne(ticketId);
    const attachment = await this.attachmentRepo.findOne({
      where: { id: attachmentId, ticketId },
    });
    if (!attachment) {
      throw new NotFoundException(
        `Attachment ${attachmentId} not found on ticket ${ticketId}`,
      );
    }

    // Delete the DB row first; if the unlink fails we log and continue —
    // an orphaned blob is recoverable, a dangling row is not.
    try {
      await this.attachmentRepo.delete({ id: attachmentId, ticketId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new InternalServerErrorException(`Delete failed: ${msg}`);
    }

    try {
      await fs.unlink(attachment.storedPath);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(
        `Attachment ${attachmentId} row deleted but blob unlink failed at ${attachment.storedPath}: ${msg}`,
      );
    }
  }
}
