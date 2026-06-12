import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json({ error: "Missing GROQ_API_KEY." }, { status: 500 });
    }

    const { transcript } = await req.json();

    if (!transcript || transcript.trim().length < 30) {
      return NextResponse.json(
        { error: "Transcript is too short to analyze." },
        { status: 400 }
      );
    }

    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

    const completion = await groq.chat.completions.create({
      model: "llama-3.1-8b-instant",
      messages: [
        {
          role: "system",
          content: `You are an expert meeting notes assistant. Analyze the meeting transcript and return a JSON object with exactly these fields:
- "summary": string (2–4 sentences covering the main topics discussed)
- "actionItems": array of strings (concrete tasks to be done, each starting with an action verb such as Review, Send, Schedule, Follow up, Prepare, Contact)
- "decisions": array of strings (key decisions that were made during the meeting)

If no action items or decisions are present, return empty arrays. Return ONLY valid JSON — no markdown fences, no extra text.`,
        },
        {
          role: "user",
          content: `Meeting transcript:\n\n${transcript}`,
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
      max_tokens: 1024,
    });

    const raw = completion.choices[0].message.content ?? "{}";
    const result = JSON.parse(raw);

    return NextResponse.json({
      summary: typeof result.summary === "string" ? result.summary : "",
      actionItems: Array.isArray(result.actionItems) ? result.actionItems : [],
      decisions: Array.isArray(result.decisions) ? result.decisions : [],
    });
  } catch (error: unknown) {
    console.error("Analysis error:", error);
    const message = error instanceof Error ? error.message : "Analysis failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
