import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const { text, imageBase64, imagesBase64 } = await req.json();
    const apiKey = process.env.GROQ_API_KEY || process.env.NEXT_PUBLIC_GROQ_API_KEY;

    if (!apiKey) {
      return NextResponse.json({
        success: false,
        error: 'GROQ_API_KEY not configured. Using client parser fallback.'
      }, { status: 400 });
    }

    const systemPrompt = `You are an honest, accurate financial transaction extraction assistant.
Analyze the user's input (multiple lines of text, sentences, or receipt/invoice images) and extract each distinct transaction as a separate draft item.

CRITICAL INSTRUCTIONS:
1. Never invent or hallucinate missing information.
2. If the amount is not explicitly stated or visible, set "amount": null. Do NOT guess an amount.
3. If category is ambiguous, set "category": "Other".
4. If the date is not explicitly stated, relative (e.g. yesterday, last Friday), or visible, set "date": null. Do NOT invent today's date.
5. Create a separate transaction object for each separate transaction line or receipt.

Output Schema:
{
  "transactions": [
    {
      "amount": number | null,
      "type": "EXPENSE" | "INCOME",
      "category": "Food & Groceries" | "Housing & Rent" | "Utilities" | "Transport" | "Entertainment" | "Healthcare" | "Shopping" | "Travel" | "Tech" | "Salary" | "Other",
      "description": string,
      "date": string | null,
      "isUncertain": boolean,
      "uncertaintyReason": string | null
    }
  ]
}

Return ONLY valid JSON without any markdown formatting or commentary.`;

    const allImages = imagesBase64 || (imageBase64 ? [imageBase64] : []);
    const messages: any[] = [{ role: 'system', content: systemPrompt }];

    if (allImages.length > 0) {
      const contentParts: any[] = [
        { type: 'text', text: text || 'Extract transaction details from these uploaded receipts/screenshots without inventing missing fields.' }
      ];
      allImages.forEach((img: string) => {
        contentParts.push({ type: 'image_url', image_url: { url: img } });
      });
      messages.push({ role: 'user', content: contentParts });
    } else {
      messages.push({ role: 'user', content: text || 'Extract transactions' });
    }

    const model = allImages.length > 0 ? 'llama-3.2-11b-vision-preview' : 'llama-3.3-70b-versatile';

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.0,
        response_format: { type: 'json_object' }
      })
    });

    if (!response.ok) {
      const err = await response.text();
      return NextResponse.json({ success: false, error: err }, { status: response.status });
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    const parsed = JSON.parse(content || '{}');

    const transactionsList = parsed.transactions || (parsed.amount !== undefined ? [parsed] : []);

    return NextResponse.json({
      success: true,
      transactions: transactionsList
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message || 'Extraction failed'
    }, { status: 500 });
  }
}
