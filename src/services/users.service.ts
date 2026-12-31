import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { FindOptionsWhere, ILike, Repository } from 'typeorm';
import {
  CreateAdminUserDto,
  UpdateAdminUserDto,
  UserListQueryDto,
} from '../auth/dto/admin-user.dto';
import { ActivityActorContext } from '../common/activity/activity-context';
import { S3Service } from '../common/s3/s3.service';
import {
  nextSerialCode,
  USER_CODE_PAD,
  USER_CODE_PREFIX,
} from '../common/utils/serial-code.util';
import {
  ActivityAction,
  ActivityModule,
} from '../database/entities/activity.entity';
import { ProfileType, User } from '../database/entities/user.entity';
import { Role } from '../database/entities/role.entity';
import { ActivitiesService } from './activities.service';

export type CreateUserData = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  avatar?: string;
  deviceId?: string;
  fcmToken?: string;
  ip?: string;
  appVersion?: string;
  profileType: ProfileType;
  role: Role;
};

export type CreateSocialUserData = {
  name: string;
  email: string;
  phone?: string;
  avatar?: string | null;
  deviceId?: string;
  fcmToken?: string;
  ip?: string;
  appVersion?: string;
  profileType: ProfileType;
  role: Role;
};

type SafeUser = Omit<User, 'password'>;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly activitiesService: ActivitiesService,
    private readonly s3Service: S3Service,
  ) {}

  async create(data: CreateUserData): Promise<User> {
    const user = await this.usersRepository.save(
      this.usersRepository.create({
        name: data.name,
        email: data.email,
        password: data.password,
        phone: data.phone,
        avatar: data.avatar,
        deviceId: data.deviceId,
        fcmToken: data.fcmToken,
        ip: data.ip,
        appVersion: data.appVersion,
        profileType: data.profileType,
        role: data.role,
        roleId: data.role.id,
        code: await this.generateUniqueCode(),
        isEmailVerified: false,
      }),
    );
    return this.findByIdOrFail(user.id);
  }

  async createSocialUser(data: CreateSocialUserData): Promise<User> {
    const user = await this.usersRepository.save(
      this.usersRepository.create({
        name: data.name,
        email: data.email,
        password: null,
        phone: data.phone,
        avatar: data.avatar,
        deviceId: data.deviceId,
        fcmToken: data.fcmToken,
        ip: data.ip,
        appVersion: data.appVersion,
        profileType: data.profileType,
        role: data.role,
        roleId: data.role.id,
        code: await this.generateUniqueCode(),
        isEmailVerified: true,
      }),
    );
    return this.findByIdOrFail(user.id);
  }

  async createAdminUser(
    dto: CreateAdminUserDto,
    activity?: ActivityActorContext,
  ): Promise<SafeUser> {
    const email = dto.email.toLowerCase().trim();
    const existing = await this.usersRepository.findOne({ where: { email } });
    if (existing) {
      throw new ConflictException('Email already registered');
    }

    const role = await this.findActiveRoleOrFail(dto.roleId);
    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const user = await this.usersRepository.save(
      this.usersRepository.create({
        name: dto.name.trim(),
        email,
        password: hashedPassword,
        phone: dto.phone ?? null,
        avatar: dto.avatar ?? null,
        profileType: dto.profileType ?? ProfileType.USER,
        role,
        roleId: role.id,
        code: await this.generateUniqueCode(),
        isEmailVerified: true,
      }),
    );

    const safe = this.toSafeUser(await this.findByIdOrFail(user.id));

    await this.activitiesService.logAction(
      {
        action: ActivityAction.CREATE,
        module: ActivityModule.USERS_ACCESS,
        entityType: 'User',
        entityId: safe.id,
        record: safe.email ?? safe.name,
        description: `Created user ${safe.name}`,
        metadata: { roleId: safe.roleId, profileType: safe.profileType },
      },
      activity,
    );

    return safe;
  }

  async findAllAdmin(query: UserListQueryDto) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 10));
    const skip = (page - 1) * limit;

    const where: FindOptionsWhere<User> = {};
    if (query.roleId) {
      where.roleId = query.roleId;
    }
    if (query.profileType) {
      where.profileType = query.profileType;
    }
    if (query.isEmailVerified !== undefined) {
      where.isEmailVerified = query.isEmailVerified;
    }

    const search = query.search?.trim();
    const whereClause: FindOptionsWhere<User>[] | FindOptionsWhere<User> =
      search
        ? [
            { ...where, name: ILike(`%${search}%`) },
            { ...where, email: ILike(`%${search}%`) },
            { ...where, phone: ILike(`%${search}%`) },
            { ...where, code: ILike(`%${search}%`) },
          ]
        : where;

    const [rows, total] = await this.usersRepository.findAndCount({
      where: whereClause,
      relations: { role: { permissions: true } },
      order: { createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return {
      data: rows.map((user) => this.toSafeUser(user)),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOneAdmin(id: string): Promise<SafeUser> {
    return this.toSafeUser(await this.findByIdOrFail(id));
  }

  async updateAdminUser(
    id: string,
    dto: UpdateAdminUserDto,
    activity?: ActivityActorContext,
  ): Promise<SafeUser> {
    const user = await this.findByIdOrFail(id);

    if (dto.email !== undefined) {
      const email = dto.email.toLowerCase().trim();
      if (email !== user.email) {
        const existing = await this.usersRepository.findOne({
          where: { email },
        });
        if (existing && existing.id !== id) {
          throw new ConflictException('Email already registered');
        }
      }
      user.email = email;
    }

    if (dto.roleId !== undefined) {
      const role = await this.findActiveRoleOrFail(dto.roleId);
      user.role = role;
      user.roleId = role.id;
    }

    if (dto.name !== undefined) user.name = dto.name.trim();
    if (dto.profileType !== undefined) user.profileType = dto.profileType;
    if (dto.phone !== undefined) user.phone = dto.phone;
    if (dto.avatar !== undefined) user.avatar = dto.avatar;

    if (dto.password !== undefined) {
      user.password = await bcrypt.hash(dto.password, 10);
    }

    await this.usersRepository.save(user);
    const safe = this.toSafeUser(await this.findByIdOrFail(id));

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.USERS_ACCESS,
        entityType: 'User',
        entityId: id,
        record: safe.email ?? safe.name,
        description: `Updated user ${safe.name}`,
        metadata: { roleId: safe.roleId, profileType: safe.profileType },
      },
      activity,
    );

    return safe;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOne({
      where: { email },
      relations: { role: { permissions: true } },
    });
  }

  async findByCode(code: string): Promise<User | null> {
    return this.usersRepository.findOne({
      where: { code },
      relations: { role: { permissions: true } },
    });
  }

  async findById(id: string): Promise<User | null> {
    return this.usersRepository.findOne({
      where: { id },
      relations: { role: { permissions: true } },
    });
  }

  async findByIdOrFail(id: string): Promise<User> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async updatePassword(userId: string, hashedPassword: string): Promise<void> {
    await this.usersRepository.update(userId, { password: hashedPassword });
  }

  async markEmailVerified(userId: string): Promise<User> {
    await this.usersRepository.update(userId, { isEmailVerified: true });
    return this.findByIdOrFail(userId);
  }

  async touchLastLogin(userId: string): Promise<void> {
    await this.usersRepository.update(userId, { lastLoginAt: new Date() });
  }

  async updateProfile(
    userId: string,
    data: Partial<
      Pick<
        User,
        'name' | 'phone' | 'avatar' | 'deviceId' | 'fcmToken' | 'appVersion'
      >
    >,
  ): Promise<User> {
    await this.usersRepository.update(userId, data);
    return this.findByIdOrFail(userId);
  }

  /**
   * Upload / replace user avatar.
   * Works whether or not an avatar already exists — old S3 object is removed after the new one is set.
   */
  async uploadAvatar(
    userId: string,
    file?: Express.Multer.File,
    activity?: ActivityActorContext,
  ) {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('Avatar must be an image');
    }

    const user = await this.findByIdOrFail(userId);
    const previous = user.avatar;

    const ext = this.fileExtension(file.originalname, file.mimetype);
    const key = `users/${userId}/avatar/${randomUUID()}${ext}`;
    await this.s3Service.uploadObject(key, file.buffer, file.mimetype);

    user.avatar = key;
    await this.usersRepository.save(user);

    if (previous) {
      try {
        await this.s3Service.deleteObject(previous);
      } catch {
        // continue — new avatar already saved
      }
    }

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.USERS_ACCESS,
        entityType: 'User',
        entityId: userId,
        record: user.email ?? user.name,
        description: `Updated avatar for ${user.name}`,
      },
      activity,
    );

    return this.toUserAvatarResponse(await this.findByIdOrFail(userId));
  }

  async removeAvatar(userId: string, activity?: ActivityActorContext) {
    const user = await this.findByIdOrFail(userId);
    if (!user.avatar) {
      throw new NotFoundException('User avatar not found');
    }

    try {
      await this.s3Service.deleteObject(user.avatar);
    } catch {
      // continue
    }

    user.avatar = null;
    await this.usersRepository.save(user);

    await this.activitiesService.logAction(
      {
        action: ActivityAction.UPDATE,
        module: ActivityModule.USERS_ACCESS,
        entityType: 'User',
        entityId: userId,
        record: user.email ?? user.name,
        description: `Removed avatar for ${user.name}`,
      },
      activity,
    );

    return this.toUserAvatarResponse(await this.findByIdOrFail(userId));
  }

  private toUserAvatarResponse(user: User) {
    const safe = this.toSafeUser(user);
    return {
      ...safe,
      avatarUrl: safe.avatar ? this.s3Service.getObjectUrl(safe.avatar) : null,
    };
  }

  private fileExtension(originalName: string, mimeType: string): string {
    const fromName = originalName.includes('.')
      ? originalName.slice(originalName.lastIndexOf('.'))
      : '';
    if (fromName && fromName.length <= 10) {
      return fromName.toLowerCase();
    }
    if (mimeType === 'image/png') return '.png';
    if (mimeType === 'image/jpeg') return '.jpg';
    if (mimeType === 'image/webp') return '.webp';
    if (mimeType === 'image/gif') return '.gif';
    return '';
  }

  private async findActiveRoleOrFail(roleId: string): Promise<Role> {
    const role = await this.roleRepository.findOne({
      where: { id: roleId, isActive: true },
      relations: { permissions: true },
    });
    if (!role) {
      throw new NotFoundException('Role not found or inactive');
    }
    return role;
  }

  private toSafeUser(user: User): SafeUser {
    const { password: _password, ...safe } = user;
    return safe;
  }

  private async generateUniqueCode(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = await nextSerialCode(
        this.usersRepository,
        USER_CODE_PREFIX,
        'code',
        USER_CODE_PAD,
        attempt,
      );
      const existing = await this.usersRepository.findOne({ where: { code } });
      if (!existing) {
        return code;
      }
    }
    throw new ConflictException('Could not generate unique user code');
  }
}
