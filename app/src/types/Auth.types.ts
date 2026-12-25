export type TAuthRole = 'user' | 'admin'

export type TLoginRequest = {
  identifier: string
  password: string
}

export type TSessionResponse = {
  id: number
  role: TAuthRole
}
