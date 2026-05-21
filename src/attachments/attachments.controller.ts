import {
  BadRequestException,
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Auditable } from '../audit-log/decorators/auditable.decorator';
import { AuditAction } from '../audit-log/enums/audit-action.enum';
import { AuditEntityType } from '../audit-log/enums/audit-entity-type.enum';
import { AttachmentsService } from './attachments.service';

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'application/pdf',
  'text/plain',
]);

@Controller('tickets/:ticketId/attachments')
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @HttpCode(200)
  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10_000_000 },
      fileFilter: (_req, file, cb) => {
        if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
          cb(null, true);
        } else {
          cb(
            new BadRequestException(
              `MIME type "${file.mimetype}" is not allowed. Allowed: image/png, image/jpeg, application/pdf, text/plain`,
            ),
            false,
          );
        }
      },
    }),
  )
  @Auditable({ entityType: AuditEntityType.TICKET, action: AuditAction.UPDATE })
  upload(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Missing multipart field "file"');
    }
    return this.attachmentsService.upload(ticketId, file);
  }

  @HttpCode(200)
  @Delete(':attachmentId')
  @Auditable({ entityType: AuditEntityType.TICKET, action: AuditAction.UPDATE })
  remove(
    @Param('ticketId', ParseIntPipe) ticketId: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
  ) {
    return this.attachmentsService.remove(ticketId, attachmentId);
  }
}
