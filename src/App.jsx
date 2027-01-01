import { useLayoutEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Sample from './pages/Sample'
import Order from './pages/Order'
import Commission from './pages/Commission'
import AssessmentPage from './pages/AssessmentPage'
import AssessmentTest from './pages/AssessmentTest'

export default function App() {
  const { pathname } = useLocation()
  // A new page starts at its top, wherever the link to it was
  useLayoutEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }) }, [pathname])

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/commission" element={<Commission />} />
      <Route path="/samples/:slug" element={<Sample />} />
      <Route path="/order/:token" element={<Order />} />
      <Route path="/assessment" element={<AssessmentPage />} />
      <Route path="/test/assessment" element={<AssessmentTest />} />
    </Routes>
  )
}
