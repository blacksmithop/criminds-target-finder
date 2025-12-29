import { type NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { token, user, id } = body

    const response = await fetch("https://criminds.com/v2/user/profile", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        token: token,
        user: user,
      },
      body: JSON.stringify({
        id,
      }),
    })
    // </CHANGE>

    const data = await response.json()

    if (!response.ok) {
      return NextResponse.json({ error: "Failed to fetch profile" }, { status: response.status })
    }

    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
