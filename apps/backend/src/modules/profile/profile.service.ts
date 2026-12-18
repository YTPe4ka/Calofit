import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Gender, Goal } from '@prisma/client';
import { differenceInYears } from 'date-fns';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { CreateProfileDto } from './dto/create-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class ProfileService {
  constructor(
    private prisma: PrismaService,
    private storageService: StorageService,
  ) {}

  async create(userId: string, dto: CreateProfileDto) {
    const exists = await this.prisma.profile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (exists) {
      throw new ConflictException({
        error: 'CONFLICT',
        message: 'Profil allaqachon mavjud',
      });
    }

    if (new Date(dto.dateOfBirth) > new Date()) {
      throw new BadRequestException({
        error: 'BAD_REQUEST',
        message: "Tug'ilgan sana kelajakda bo'lishi mumkin emas",
      });
    }

    const dailyCalorieGoal = this.calculateDailyCalorieGoal(dto);

    const profile = await this.prisma.profile.create({
      data: {
        userId,
        name: dto.name,
        dateOfBirth: new Date(dto.dateOfBirth),
        gender: dto.gender,
        heightCm: dto.heightCm,
        weightKg: dto.weightKg,
        targetWeightKg: dto.targetWeightKg ?? null,
        goal: dto.goal,
        dailyCalorieGoal,
      },
    });

    await this.prisma.weightLog.create({
      data: {
        userId,
        weightKg: dto.weightKg,
        note: 'Initial weight',
      },
    });

    return profile;
  }

  async findByUserId(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
    });

    if (!profile) {
      throw new NotFoundException({
        error: 'NOT_FOUND',
        message: 'Profil topilmadi',
      });
    }

    return profile;
  }

  async update(userId: string, dto: UpdateProfileDto) {
    const existing = await this.prisma.profile.findUnique({
      where: { userId },
    });

    if (!existing) {
      return this.create(userId, {
        name: dto.name?.trim() || 'Foydalanuvchi',
        dateOfBirth: dto.dateOfBirth || '1998-01-01',
        gender: dto.gender || Gender.FEMALE,
        heightCm: dto.heightCm ?? 170,
        weightKg: dto.weightKg ?? 65,
        goal: dto.goal || Goal.MAINTAIN,
      });
    }

    if (dto.dateOfBirth && new Date(dto.dateOfBirth) > new Date()) {
      throw new BadRequestException({
        error: 'BAD_REQUEST',
        message: "Tug'ilgan sana kelajakda bo'lishi mumkin emas",
      });
    }

    // Merge existing with updates for recalculation
    const merged = {
      name: dto.name ?? existing.name,
      dateOfBirth: dto.dateOfBirth
        ? dto.dateOfBirth
        : existing.dateOfBirth.toISOString(),
      gender: dto.gender ?? existing.gender,
      heightCm: dto.heightCm ?? existing.heightCm,
      weightKg: Number(dto.weightKg ?? existing.weightKg),
      goal: dto.goal ?? existing.goal,
    };

    const dailyCalorieGoal = this.calculateDailyCalorieGoal(merged);

    const updated = await this.prisma.profile.update({
      where: { userId },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.dateOfBirth && { dateOfBirth: new Date(dto.dateOfBirth) }),
        ...(dto.gender && { gender: dto.gender }),
        ...(dto.heightCm && { heightCm: dto.heightCm }),
        ...(dto.weightKg && { weightKg: dto.weightKg }),
        ...(dto.targetWeightKg !== undefined && {
          targetWeightKg: dto.targetWeightKg,
        }),
        ...(dto.goal && { goal: dto.goal }),
        dailyCalorieGoal,
      },
    });

    if (
      dto.weightKg !== undefined &&
      Number(dto.weightKg) !== Number(existing.weightKg)
    ) {
      await this.prisma.weightLog.create({
        data: {
          userId,
          weightKg: dto.weightKg,
        },
      });
    }

    return updated;
  }

  // ─── Weight History ───────────────────────────────────
  async getWeightHistory(userId: string) {
    const logs = await this.prisma.weightLog.findMany({
      where: { userId },
      orderBy: { recordedAt: 'desc' },
      take: 100,
    });

    return logs.map((log) => ({
      id: log.id,
      weightKg: Number(log.weightKg),
      note: log.note,
      recordedAt: log.recordedAt,
    }));
  }

  async logWeight(userId: string, weightKg: number, note?: string) {
    if (!weightKg || weightKg < 25 || weightKg > 350) {
      throw new BadRequestException({
        error: 'BAD_REQUEST',
        message: 'Weight must be between 25 and 350 kg',
      });
    }

    const existing = await this.prisma.profile.findUnique({
      where: { userId },
    });

    const entry = await this.prisma.weightLog.create({
      data: {
        userId,
        weightKg,
        note: note?.trim() || null,
      },
    });

    if (existing) {
      const dailyCalorieGoal = this.calculateDailyCalorieGoal({
        dateOfBirth: existing.dateOfBirth.toISOString(),
        gender: existing.gender,
        heightCm: existing.heightCm,
        weightKg,
        goal: existing.goal,
      });

      await this.prisma.profile.update({
        where: { userId },
        data: { weightKg, dailyCalorieGoal },
      });
    }

    return {
      id: entry.id,
      weightKg: Number(entry.weightKg),
      note: entry.note,
      recordedAt: entry.recordedAt,
    };
  }

  // ─── Private Progress Photos ("До / После") ───────────
  async getProgressPhotos(userId: string) {
    const photos = await this.prisma.progressPhoto.findMany({
      where: { userId },
      orderBy: { takenAt: 'desc' },
      take: 30,
    });

    return Promise.all(
      photos.map(async (p) => {
        let imageUrl = '';
        try {
          imageUrl = await this.storageService.getSignedUrl(p.storageKey);
        } catch {}
        return {
          id: p.id,
          imageUrl,
          weightKg: p.weightKg ? Number(p.weightKg) : null,
          note: p.note,
          takenAt: p.takenAt,
        };
      }),
    );
  }

  async uploadProgressPhoto(
    userId: string,
    file: Express.Multer.File,
    weightKg?: number,
    note?: string,
  ) {
    if (!file) {
      throw new BadRequestException({
        error: 'BAD_REQUEST',
        message: 'Rasm fayli yuklanmadi',
      });
    }

    const { storageKey } = await this.storageService.upload(
      file.buffer,
      file.mimetype,
      `progress/${userId}`,
    );

    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { weightKg: true },
    });

    const resolvedWeight =
      weightKg && !isNaN(weightKg)
        ? weightKg
        : profile?.weightKg
          ? Number(profile.weightKg)
          : null;

    const created = await this.prisma.progressPhoto.create({
      data: {
        userId,
        storageKey,
        weightKg: resolvedWeight,
        note: note?.trim() || null,
      },
    });

    let imageUrl = '';
    try {
      imageUrl = await this.storageService.getSignedUrl(storageKey);
    } catch {}

    return {
      id: created.id,
      imageUrl,
      weightKg: created.weightKg ? Number(created.weightKg) : null,
      note: created.note,
      takenAt: created.takenAt,
    };
  }

  async deleteProgressPhoto(userId: string, photoId: string) {
    const photo = await this.prisma.progressPhoto.findUnique({
      where: { id: photoId },
    });
    if (!photo || photo.userId !== userId) {
      throw new NotFoundException({
        error: 'NOT_FOUND',
        message: 'Rasm topilmadi',
      });
    }
    await this.prisma.progressPhoto.delete({ where: { id: photoId } });
    return { success: true };
  }

  // ─── TDEE Calculation (Mifflin-St Jeor) ──────────────
  private calculateDailyCalorieGoal(dto: {
    dateOfBirth: string;
    gender: Gender;
    heightCm: number;
    weightKg: number;
    goal: Goal;
  }): number {
    let age = differenceInYears(new Date(), new Date(dto.dateOfBirth));
    if (isNaN(age) || age < 5 || age > 120) {
      age = 25; // Безопасное значение по умолчанию
    }

    const weight = Number(dto.weightKg) || 70;
    const height = Number(dto.heightCm) || 170;

    const bmr =
      dto.gender === Gender.MALE
        ? 10 * weight + 6.25 * height - 5 * age + 5
        : 10 * weight + 6.25 * height - 5 * age - 161;

    // Использование адаптированного коэффициента активности
    const activityMultiplier = weight > 140 ? 1.35 : 1.55;
    const tdee = Math.round(bmr * activityMultiplier);

    const adjustments: Record<Goal, number> = {
      [Goal.LOSE_WEIGHT]: -500,
      [Goal.MAINTAIN]: 0,
      [Goal.GAIN_WEIGHT]: 300,
    };

    const target = Math.round(tdee + (adjustments[dto.goal] ?? 0));

    // Безопасный диапазон нормы (1200 - 5000 ккал) для предотвращения аномалий
    return Math.min(5000, Math.max(1200, target));
  }
}
