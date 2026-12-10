import { Navigate, type RouteObject } from 'react-router-dom'
import { AuthLayout } from '@/components/layout/auth-layout'
import { ActivitiesPage } from '@/modules/activities/activities-page'
import { ActivityComposerPage } from '@/modules/activities/activity-composer-page'
import { ActivityDetailsPage } from '@/modules/activities/activity-details-page'
import { ActivityGroupDeliveryPage } from '@/modules/activities/activity-group-delivery-page'
import { AuthLoadingPage } from '@/modules/auth/auth-loading-page'
import { LoginPage } from '@/modules/auth/login-page'
import { RegisterPage } from '@/modules/auth/register-page'
import { ClassroomDetailsPage } from '@/modules/classrooms/classroom-details-page'
import { ClassroomsPage } from '@/modules/classrooms/classrooms-page'
import { GitHubIntegrationPage } from '@/modules/github-integration/github-integration-page'
import { GroupsPage } from '@/modules/groups/groups-page'
import { HomePage } from '@/modules/home/home-page'
import { LoadingPage } from '@/modules/loading/loading-page'
import { MentorsPage } from '@/modules/mentors/mentors-page'
import { MyProfilePage } from '@/modules/my-profile/my-profile-page'
import { CreateProjectPage } from '@/modules/my-project/create-project-page'
import { MyProjectPage } from '@/modules/my-project/my-project-page'
import { NotificationsPage } from '@/modules/notifications/notifications-page'
import { ProfilePage } from '@/modules/profile/profile-page'
import { ProjectCustomizePage } from '@/modules/projects/project-customize-page'
import { ProjectDetailsPage } from '@/modules/projects/project-details-page'
import { ProjectsPage } from '@/modules/projects/projects-page'
import { UsersPage } from '@/modules/users/users-page'
import { appRoutes } from './routes'

export const appRouterRoutes = [
  { path: appRoutes.login, Component: LoginPage },
  { path: appRoutes.register, Component: RegisterPage },
  { path: appRoutes.authLoading, Component: AuthLoadingPage },
  { path: appRoutes.loading, Component: LoadingPage },
  {
    Component: AuthLayout,
    children: [
      {
        path: appRoutes.home,
        children: [{ index: true, Component: HomePage }],
      },
      {
        path: appRoutes.users,
        children: [{ index: true, Component: UsersPage }],
      },
      {
        path: appRoutes.mentors,
        children: [{ index: true, Component: MentorsPage }],
      },
      {
        path: appRoutes.projects,
        children: [
          { index: true, Component: ProjectsPage },
          { path: ':projectName', Component: ProjectDetailsPage },
          { path: ':projectName/customize', Component: ProjectCustomizePage },
        ],
      },
      {
        path: appRoutes.activities,
        children: [
          { index: true, Component: ActivitiesPage },
          { path: 'new', Component: ActivityComposerPage },
          {
            path: ':activityId/groups/:groupId',
            Component: ActivityGroupDeliveryPage,
          },
          { path: ':activityId', Component: ActivityDetailsPage },
        ],
      },
      {
        path: appRoutes.groups,
        children: [{ index: true, Component: GroupsPage }],
      },
      {
        path: appRoutes.classrooms,
        children: [
          { index: true, Component: ClassroomsPage },
          { path: ':classroomId', Component: ClassroomDetailsPage },
        ],
      },
      {
        path: appRoutes.profile,
        children: [{ index: true, Component: MyProfilePage }],
      },
      {
        path: appRoutes.githubIntegration,
        children: [{ index: true, Component: GitHubIntegrationPage }],
      },
      {
        path: appRoutes.notifications,
        children: [{ index: true, Component: NotificationsPage }],
      },
      {
        path: appRoutes.myProject,
        children: [{ index: true, Component: MyProjectPage }],
      },
      {
        path: appRoutes.createMyProject,
        children: [{ index: true, Component: CreateProjectPage }],
      },
      {
        path: `${appRoutes.profile}/:githubUsername`,
        Component: ProfilePage,
      },
    ],
  },
  { path: '*', element: <Navigate to={appRoutes.login} replace /> },
] satisfies RouteObject[]
