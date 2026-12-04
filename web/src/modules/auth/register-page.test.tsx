import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import {
  formatSelectedClassroom,
  RegisterPage,
  registrationConfirmationSchema,
} from './register-page'

describe('RegisterPage', () => {
  it('shows the data required to create a student account', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>
    )

    expect(html).toContain('id="register-name"')
    expect(html).toContain('id="register-classroom"')
    expect(html).toContain('id="register-email"')
    expect(html).toContain('id="register-registration"')
    expect(html).toContain('id="register-password"')
    expect(html).toContain('id="register-password-confirmation"')
    expect(html).not.toContain('aria-controls="register-password-confirmation"')
    expect(html).toContain('Criar conta')
    expect(html).toContain('Já possui conta?')
  })

  it('requires a six-digit email confirmation code', () => {
    expect(registrationConfirmationSchema.safeParse({ code: '12345' }).success).toBe(false)
    expect(registrationConfirmationSchema.safeParse({ code: '123456' }).success).toBe(true)
  })

  it('formats the selected classroom label instead of its persisted id', () => {
    expect(
      formatSelectedClassroom('classroom-uuid', [
        { id: 'classroom-uuid', name: 'Turma A', semester: '2026.2' },
      ])
    ).toBe('Turma A · 2026.2')
  })
})
