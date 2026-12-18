import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ProfileService } from './profile.service';
import { CreateProfileDto } from './dto/create-profile.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('profile')
@ApiBearerAuth()
@Controller('profile')
export class ProfileController {
  constructor(private profileService: ProfileService) {}

  @Get()
  @ApiOperation({ summary: "Profilni ko'rish" })
  @ApiResponse({ status: 200, description: "Profil ma'lumotlari" })
  @ApiResponse({ status: 404, description: 'Profil topilmadi' })
  getProfile(@CurrentUser('id') userId: string) {
    return this.profileService.findByUserId(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Profil yaratish' })
  @ApiResponse({ status: 201, description: 'Profil yaratildi' })
  @ApiResponse({ status: 409, description: 'Profil allaqachon mavjud' })
  createProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateProfileDto,
  ) {
    return this.profileService.create(userId, dto);
  }

  @Patch()
  @ApiOperation({ summary: 'Profilni yangilash' })
  @ApiResponse({ status: 200, description: 'Profil yangilandi' })
  updateProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.profileService.update(userId, dto);
  }

  @Get('weight-history')
  @ApiOperation({ summary: 'Vazn tarixini olish' })
  getWeightHistory(@CurrentUser('id') userId: string) {
    return this.profileService.getWeightHistory(userId);
  }

  @Post('weight')
  @ApiOperation({ summary: 'Yangi vazn kiritish' })
  logWeight(
    @CurrentUser('id') userId: string,
    @Body() body: { weightKg: number; note?: string },
  ) {
    return this.profileService.logWeight(
      userId,
      Number(body?.weightKg),
      body?.note,
    );
  }

  @Get('progress-photos')
  @ApiOperation({ summary: 'Shaxsiy progress rasmlari (Do / Posle)' })
  getProgressPhotos(@CurrentUser('id') userId: string) {
    return this.profileService.getProgressPhotos(userId);
  }

  @Post('progress-photos')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  @ApiOperation({ summary: 'Progress rasmini yuklash' })
  uploadProgressPhoto(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { weightKg?: string; note?: string },
  ) {
    const parsedWeight = body?.weightKg ? Number(body.weightKg) : undefined;
    return this.profileService.uploadProgressPhoto(
      userId,
      file,
      parsedWeight,
      body?.note,
    );
  }

  @Delete('progress-photos/:id')
  @ApiOperation({ summary: 'Progress rasmini o‘chirish' })
  deleteProgressPhoto(
    @CurrentUser('id') userId: string,
    @Param('id') photoId: string,
  ) {
    return this.profileService.deleteProgressPhoto(userId, photoId);
  }
}
