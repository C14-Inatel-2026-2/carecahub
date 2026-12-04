import { ApiProperty } from '@nestjs/swagger'
import type { GetProjectDto } from '@/resources/projects/dto/get-project.dto'
import type { GetUserWithGitHubDetails } from '@/resources/users/user.interface'
import { BaseDto } from '@/utils/dtos/base.dto'
import { QueryDto } from '@/utils/dtos/query.dto'
import { MAX_GROUP_MEMBERS } from '../group.constants'

export type GroupTag = 'no_project' | 'full' | 'space_available'

export class GetGroupQueryDto extends QueryDto {}

export type GetGroupDtoRecord = {
  id: string
  friendlyId: string
  leaderId: string
  classroomId: string | null
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

export class GetGroupDto extends BaseDto<GetGroupDto> {
  @ApiProperty()
  friendlyId: string

  @ApiProperty()
  leaderId: string

  @ApiProperty({ required: false })
  classroomId?: string

  @ApiProperty({ type: [String] })
  tags: GroupTag[]

  @ApiProperty({ type: [Object] })
  members: GetUserWithGitHubDetails[]

  @ApiProperty({ type: Object, nullable: true })
  project: GetProjectDto | null

  static toDto(
    group: GetGroupDtoRecord,
    members: GetUserWithGitHubDetails[] = [],
    project: GetProjectDto | null = null,
  ): GetGroupDto {
    const tags: GroupTag[] = [members.length >= MAX_GROUP_MEMBERS ? 'full' : 'space_available']
    if (!project) tags.push('no_project')

    return {
      id: group.id,
      friendlyId: group.friendlyId,
      leaderId: group.leaderId,
      ...(group.classroomId ? { classroomId: group.classroomId } : {}),
      tags,
      members,
      project,
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
      deletedAt: group.deletedAt ?? undefined,
    }
  }
}
