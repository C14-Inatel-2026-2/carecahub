import { ApiProperty } from '@nestjs/swagger'
import {
  IsEmail,
  IsInt,
  IsString,
  IsStrongPassword,
  IsUUID,
  Length,
  MinLength,
} from 'class-validator'

export class RegisterDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  name: string

  @ApiProperty()
  @IsEmail()
  email: string

  @ApiProperty()
  @IsInt()
  registration: number

  @ApiProperty()
  @IsUUID()
  classroomId: string

  @ApiProperty()
  @IsString()
  @Length(1, 2)
  classroom: string

  @ApiProperty()
  @IsString()
  @IsStrongPassword()
  password: string
}

export class ConfirmRegistrationDto {
  @ApiProperty()
  @IsString()
  verificationId: string

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6)
  code: string
}

export class ResendRegistrationCodeDto {
  @ApiProperty()
  @IsString()
  verificationId: string
}

export type RegistrationStartResponse = { verificationId: string }
