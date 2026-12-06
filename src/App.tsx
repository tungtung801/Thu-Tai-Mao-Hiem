import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import OwnerConfig from './pages/OwnerConfig'
import GameRoom from './pages/GameRoom'
import NotFound from './pages/NotFound'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/host" element={<OwnerConfig />} />
        <Route path="/owner" element={<Navigate to="/host" replace />} />
        <Route path="/room/:code" element={<GameRoom mode="player" />} />
        <Route path="/host/:code" element={<GameRoom mode="host" />} />
        <Route path="/404" element={<NotFound />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
