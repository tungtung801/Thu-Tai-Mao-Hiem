import { useNavigate } from 'react-router-dom'
import { Button, Screen, TopBar } from '../components/ui'
import { Sparkles } from '../components/Sparkles'
import { Home } from '../components/Icons'

export default function NotFound() {
  const navigate = useNavigate()
  return (
    <Screen>
      <Sparkles count={9} seed={21} />
      <TopBar />
      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <span className="text-[64px]">🙈</span>
        <h1 className="page-title text-[30px]">404</h1>
        <p className="font-display text-[15px] font-bold text-white/75">
          Trang này không tồn tại. Có thể mã phòng đã hết hạn?
        </p>
        <Button variant="orange" size="lg" icon={<Home size={20} />} onClick={() => navigate('/')}>
          VỀ TRANG CHỦ
        </Button>
      </main>
    </Screen>
  )
}
