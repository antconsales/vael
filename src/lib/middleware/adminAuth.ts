/**
 * Server-side Admin Authentication
 * Bearer token validation with timing-safe comparison
 */

import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'

const ADMIN_TOKEN = process.env.VAEL_ADMIN_TOKEN

export function validateAdminRequest(request: NextRequest): NextResponse | null {
  if (!ADMIN_TOKEN) {
    return NextResponse.json(
      { error: 'Admin access not configured. Set VAEL_ADMIN_TOKEN env var.' },
      { status: 503 }
    )
  }

  const authHeader = request.headers.get('authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return NextResponse.json(
      { error: 'Missing authorization' },
      { status: 401 }
    )
  }

  const token = authHeader.slice(7)

  try {
    const expected = Buffer.from(ADMIN_TOKEN, 'utf-8')
    const received = Buffer.from(token, 'utf-8')
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 403 })
    }
  } catch {
    return NextResponse.json({ error: 'Invalid token' }, { status: 403 })
  }

  return null // authorized
}
