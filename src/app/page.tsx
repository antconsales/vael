'use client'

/**
 * VAEL - Landing Page
 *
 * Redirect immediato a /interactive.
 * La main experience è ora in /interactive.
 */

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function LandingPage() {
  const router = useRouter()

  useEffect(() => {
    router.replace('/interactive')
  }, [router])

  return (
    <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center">
      <div className="text-center">
        <div className="text-4xl font-bold text-white/30 tracking-widest">
          VAEL
        </div>
        <div className="mt-2 text-sm text-white/20">
          Loading...
        </div>
      </div>
    </div>
  )
}
