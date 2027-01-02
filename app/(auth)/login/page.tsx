import LoginForm from './LoginForm'

export default function LoginPage() {
  const hasDemo = !!(process.env.DEMO_EMAIL && process.env.DEMO_PASSWORD)
  return <LoginForm hasDemo={hasDemo} />
}
