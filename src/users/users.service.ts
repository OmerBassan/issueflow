import {
  ConflictException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcryptjs from 'bcryptjs';
import { In, QueryFailedError, Repository } from 'typeorm';
import { Role } from '../common/enums/role.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './user.entity';

const PG_UNIQUE_VIOLATION = '23505';

@Injectable()
export class UsersService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.NODE_ENV === 'production') return;
    const count = await this.userRepo.count();
    if (count !== 0) return;
    const password = process.env.SEED_ADMIN_PASSWORD ?? 'admin123';
    const hashed = await bcryptjs.hash(password, 10);
    await this.userRepo.save({
      username: 'admin',
      email: 'admin@issueflow.dev',
      fullName: 'Default Admin',
      role: Role.ADMIN,
      password: hashed,
    });
  }

  findAll(): Promise<User[]> {
    return this.userRepo.find();
  }

  async findOne(id: number): Promise<User> {
    const user = await this.userRepo.findOneBy({ id });
    if (!user) throw new NotFoundException(`User ${id} not found`);
    return user;
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.userRepo.findOneBy({ username });
  }

  async findByUsernames(usernames: string[]): Promise<User[]> {
    if (usernames.length === 0) return [];
    return this.userRepo.findBy({ username: In(usernames) });
  }

  async create(dto: CreateUserDto): Promise<User> {
    const hashed = await bcryptjs.hash(dto.password, 10);
    const user = this.userRepo.create({ ...dto, password: hashed });
    try {
      return await this.userRepo.save(user);
    } catch (err) {
      if (err instanceof QueryFailedError) {
        const pgErr = err as QueryFailedError & {
          code?: string;
          detail?: string;
        };
        if (pgErr.code === PG_UNIQUE_VIOLATION) {
          throw new ConflictException(
            pgErr.detail ?? 'A user with this username or email already exists',
          );
        }
      }
      throw err;
    }
  }

  async update(id: number, dto: UpdateUserDto): Promise<User> {
    const user = await this.findOne(id);
    for (const [k, v] of Object.entries(dto)) {
      if (v !== undefined) (user as unknown as Record<string, unknown>)[k] = v;
    }
    return this.userRepo.save(user);
  }

  async remove(id: number): Promise<void> {
    await this.findOne(id);
    await this.userRepo.delete(id);
  }
}
