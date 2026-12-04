import {
  Bell,
  BookUser,
  Box,
  Boxes,
  ChevronLeft,
  ChevronRight,
  CircleUserRound,
  ClipboardList,
  GraduationCap,
  Home,
  User,
  Users,
} from 'lucide-react'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useList } from '@/api'
import { GitHubIcon } from '@/components/icons/github-icon'
import { Button } from '@/components/ui/button'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'
import { isMockAPIEnabled } from '@/mocks/config'
import { appRoutes } from '@/router/routes'
import type { LoggedUser } from '@/types/auth'
import { userRoleLabels } from '@/types/user'
import { pagesByRole } from './auth-layout'
import { UserAccountMenu } from './user-account-menu'

export function NotificationNavLabel({ unreadCount }: { unreadCount: number }) {
  return (
    <>
      <span className='group-data-[collapsible=icon]:hidden'>Notificações</span>
      {unreadCount > 0 && (
        <span
          aria-label={`${unreadCount} notificações não lidas`}
          className='ml-auto min-w-5 rounded-full bg-primary px-1.5 text-center text-xs text-primary-foreground group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:top-1 group-data-[collapsible=icon]:right-0'
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </>
  )
}

export function AppSidebar({ user, avatarUrl }: { user: LoggedUser; avatarUrl?: string | null }) {
  const location = useLocation()
  const { state, toggleSidebar, isMobile, setOpenMobile } = useSidebar()
  const usersLabel = user.role === 'admin' ? 'Usuários' : 'Alunos'
  const { unreadCount } = useList({
    endpoint: '/notifications',
    params: { skip: 0, take: 100 },
    disabled: isMockAPIEnabled,
  })

  useEffect(() => {
    if (isMobile) setOpenMobile(false)
  }, [isMobile, setOpenMobile])

  return (
    <Sidebar
      mobileSide='left'
      variant='floating'
      collapsible='icon'
      className='border-sidebar-border/70'
    >
      <Button
        type='button'
        variant='default'
        size='icon'
        aria-label={state === 'expanded' ? 'Recolher menu' : 'Expandir menu'}
        className={cn(
          'absolute top-9 z-999 hidden translate-x-1/2 rounded-lg border-sidebar-border bg-sidebar text-sidebar-foreground shadow-sm after:absolute after:-inset-2 after:rounded-full hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:translate-y-0! md:inline-flex',
          state === 'expanded' ? 'right-4' : 'right-2'
        )}
        onClick={toggleSidebar}
      >
        {state === 'expanded' ? <ChevronLeft /> : <ChevronRight />}
      </Button>
      <SidebarHeader className='px-3 pt-3 pb-2 group-data-[collapsible=icon]:px-3'>
        <div className='flex h-16 items-center gap-2.5 px-2'>
          <span className='flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md'>
            <img src='/carecahub.png' alt='' className='size-full object-contain' />
          </span>
          <span className='truncate text-base font-medium tracking-tight group-data-[collapsible=icon]:hidden'>
            CarecaHub
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent className='px-4 pt-2 group-data-[collapsible=icon]:px-5'>
        <SidebarMenu className='gap-0.5'>
          {pagesByRole[user.role].includes(appRoutes.home) && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === appRoutes.home}
                tooltip='Início'
                className='h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
                render={<Link to={appRoutes.home} />}
              >
                <Home />
                <span>Início</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {pagesByRole[user.role].includes(appRoutes.users) && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === appRoutes.users}
                tooltip={usersLabel}
                className='h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
                render={<Link to={appRoutes.users} />}
              >
                <BookUser />
                <span>{usersLabel}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {pagesByRole[user.role].includes(appRoutes.mentors) && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === appRoutes.mentors}
                tooltip='Monitores'
                className='h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
                render={<Link to={appRoutes.mentors} />}
              >
                <User />
                <span>Monitores</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {pagesByRole[user.role].includes(appRoutes.groups) && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === appRoutes.groups}
                tooltip='Grupos'
                className='h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
                render={<Link to={appRoutes.groups} />}
              >
                <Users />
                <span>Grupos</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {pagesByRole[user.role].includes(appRoutes.classrooms) && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname.startsWith(appRoutes.classrooms)}
                tooltip='Turmas'
                className='h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
                render={<Link to={appRoutes.classrooms} />}
              >
                <GraduationCap />
                <span>Turmas</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {pagesByRole[user.role].includes(appRoutes.projects) && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === appRoutes.projects}
                tooltip='Projetos'
                className='h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
                render={<Link to={appRoutes.projects} />}
              >
                <Boxes />
                <span>Projetos</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {pagesByRole[user.role].includes(appRoutes.myProject) && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === appRoutes.myProject}
                tooltip='Projeto'
                className='h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
                render={<Link to={appRoutes.myProject} />}
              >
                <Box />
                <span>Projeto</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {pagesByRole[user.role].includes(appRoutes.activities) && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname.startsWith(appRoutes.activities)}
                tooltip='Atividades'
                className='h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
                render={<Link to={appRoutes.activities} />}
              >
                <ClipboardList />
                <span>Atividades</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          {pagesByRole[user.role].includes(appRoutes.githubIntegration) && (
            <SidebarMenuItem>
              <SidebarMenuButton
                isActive={location.pathname === appRoutes.githubIntegration}
                tooltip='Integração GitHub'
                className='h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
                render={<Link to={appRoutes.githubIntegration} />}
              >
                <GitHubIcon />
                <span>Integração GitHub</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            <SidebarMenuButton
              isActive={location.pathname === appRoutes.notifications}
              tooltip='Notificações'
              className='relative h-12 px-2.5 font-normal text-sidebar-foreground/80 hover:text-sidebar-foreground data-active:bg-sidebar-accent/70 data-active:font-normal data-active:text-sidebar-accent-foreground [&>svg]:text-icon-muted data-active:[&>svg]:text-icon-accent [&_svg]:size-6 group-data-[collapsible=icon]:h-12! group-data-[collapsible=icon]:w-10!'
              render={<Link to={appRoutes.notifications} />}
            >
              <Bell />
              <NotificationNavLabel unreadCount={unreadCount} />
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarContent>

      {!isMobile && (
        <>
          <SidebarSeparator className='w-[15.3rem]! mx-auto group-data-[collapsible=icon]:w-12!' />
          <SidebarFooter className='px-4 pt-3 pb-2 group-data-[collapsible=icon]:px-1 overflow-hidden'>
            <div className='flex flex-wrap items-center justify-start gap-2 py-2 text-sm group-data-[collapsible=icon]:justify-center'>
              <UserAccountMenu
                user={user}
                align='start'
                side='top'
                trigger={
                  <Button
                    size='xl'
                    aria-label='Abrir menu da conta'
                    variant='ghost'
                    className='w-full justify-start overflow-hidden font-normal group-data-[collapsible=icon]:size-12! group-data-[collapsible=icon]:justify-center! group-data-[collapsible=icon]:p-0!'
                  >
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={user.name}
                        className='size-8 rounded-full object-cover'
                      />
                    ) : (
                      <CircleUserRound className='size-8 text-highlight-soft-foreground' />
                    )}
                    <div className='hidden min-w-0 flex-1 flex-col items-start gap-1 leading-tight sm:flex group-data-[collapsible=icon]:hidden!'>
                      <span className='text-xs uppercase text-muted-foreground'>
                        {userRoleLabels[user.role]}
                      </span>
                      <span className='w-full text-start truncate text-sm font-semibold'>
                        {user.name}
                      </span>
                    </div>
                  </Button>
                }
              />
            </div>
          </SidebarFooter>
        </>
      )}
    </Sidebar>
  )
}
