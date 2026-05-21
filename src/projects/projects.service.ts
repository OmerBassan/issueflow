import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UsersService } from '../users/users.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { Project } from './project.entity';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projectRepo: Repository<Project>,
    private readonly usersService: UsersService,
  ) {}

  findAll(): Promise<Project[]> {
    return this.projectRepo.find();
  }

  async findOne(id: number): Promise<Project> {
    const project = await this.projectRepo.findOneBy({ id });
    if (!project) throw new NotFoundException(`Project ${id} not found`);
    return project;
  }

  async create(dto: CreateProjectDto): Promise<Project> {
    await this.usersService.findOne(dto.ownerId);
    return this.projectRepo.save(this.projectRepo.create(dto));
  }

  async update(id: number, dto: UpdateProjectDto): Promise<Project> {
    const project = await this.findOne(id);
    for (const [k, v] of Object.entries(dto)) {
      if (v !== undefined)
        (project as unknown as Record<string, unknown>)[k] = v;
    }
    return this.projectRepo.save(project);
  }

  async softDelete(id: number): Promise<void> {
    await this.findOne(id);
    await this.projectRepo.softDelete(id);
  }

  findDeleted(): Promise<Project[]> {
    return this.projectRepo
      .createQueryBuilder('p')
      .withDeleted()
      .where('p.deletedAt IS NOT NULL')
      .getMany();
  }

  async restore(id: number): Promise<void> {
    const found = await this.projectRepo.findOne({
      where: { id },
      withDeleted: true,
    });
    if (!found) throw new NotFoundException(`Project ${id} not found`);
    if (!found.deletedAt) {
      throw new BadRequestException(`Project ${id} is not deleted`);
    }
    await this.projectRepo.restore(id);
  }
}
