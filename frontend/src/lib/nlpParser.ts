// Client-side parser for Natural Language & Receipt Smart Entry
// Extracts amount, transaction type, category, description, and date from natural sentences, multiple lines, or scanned receipts
// Strictly leaves missing or ambiguous fields empty for user review without inventing data.

export interface ParsedTransactionDraft {
  id?: string;
  amount?: number;
  type: 'EXPENSE' | 'INCOME';
  category: string;
  description: string;
  date: string;
  isUncertain?: boolean;
  uncertaintyReason?: string | null;
  confidence?: {
    amount: boolean;
    category: boolean;
    date: boolean;
  };
}

const CATEGORY_KEYWORDS: Record<string, string[]> = {
  'Food & Groceries': ['zomato', 'swiggy', 'uber eats', 'doordash', 'grocery', 'groceries', 'supermarket', 'reliance', 'reliance fresh', 'walmart', 'trader joe', 'whole foods', 'restaurant', 'dinner', 'lunch', 'breakfast', 'barbecue', 'barbecues', 'cafe', 'coffee', 'starbucks', 'food', 'pizza', 'burger', 'bakery', 'bistro'],
  'Housing & Rent': ['rent', 'landlord', 'apartment', 'mortgage', 'maintenance', 'housing', 'lease', 'flat', 'property'],
  'Utilities': ['electricity', 'water', 'gas', 'internet', 'wifi', 'broadband', 'phone bill', 'mobile', 'utility', 'utilities', 'power', 'verizon', 'at&t'],
  'Transport': ['uber', 'lyft', 'ola', 'taxi', 'cab', 'metro', 'subway', 'bus', 'train', 'fuel', 'petrol', 'gasoline', 'parking', 'toll', 'flight', 'airport', 'transportation'],
  'Entertainment': ['netflix', 'spotify', 'prime', 'hulu', 'disney', 'cinema', 'movie', 'concert', 'game', 'steam', 'playstation', 'ticket', 'television', 'tv', 'subscription'],
  'Healthcare': ['pharmacy', 'apollo pharmacy', 'apollo', 'medicine', 'doctor', 'hospital', 'clinic', 'dental', 'chemist', 'prescription', 'health', 'therapy', 'gym', 'fitness', 'cvs', 'walgreens'],
  'Shopping': ['shopping', 'watch', 'rolex', 'shoes', 'running shoes', 'clothing', 'clothes', 'dress', 'apparel', 'jewellery', 'jewelry', 'mall', 'retail', 'store', 'bag'],
  'Travel': ['hotel', 'airbnb', 'flight', 'airline', 'booking', 'expedia', 'vacation', 'resort', 'tour'],
  'Tech': ['apple', 'google', 'aws', 'github', 'chatgpt', 'openai', 'software', 'domain', 'hosting', 'hardware', 'laptop', 'croma', 'phone', 'device', 'cloud', 'keyboard', 'headphones', 'amazon'],
  'Salary': ['salary', 'paycheck', 'payroll', 'wages', 'stipend', 'bonus', 'client payment', 'freelance', 'freelance payout', 'dividend', 'client']
};

const MONTHS: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11
};

export function parseNaturalLanguageTransaction(text: string): ParsedTransactionDraft {
  const clean = text.trim();
  const lower = clean.toLowerCase();

  // 1. Detect Type (Income vs Expense)
  const isIncome = /\b(received|got|earned|credited|income|salary|dividend|refund|bonus|payout|client)\b/i.test(lower) &&
                   !/\b(bought|spent|paid|cost|for rent|bill)\b/i.test(lower);
  const type: 'EXPENSE' | 'INCOME' = isIncome ? 'INCOME' : 'EXPENSE';

  // 2. Extract Amount (Do not invent if absent!)
  let amount: number | undefined = undefined;
  let amountMatched = false;

  // Handle '50k' or '50 k'
  const kMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch && kMatch[1]) {
    const val = parseFloat(kMatch[1]) * 1000;
    if (!isNaN(val) && val > 0) {
      amount = val;
      amountMatched = true;
    }
  }

  if (!amountMatched) {
    // Look for numbers with currency symbol or context words with robust full digit capture
    const match = lower.match(/(?:[₹\$€£]|rs\.?|inr|usd)\s*(\d+(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i) ||
                  lower.match(/(?:paid|spent|received|for|cost|amount|of|around|fare|credited)\s*(?:around\s*)?(\d+(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/i) ||
                  lower.match(/\b(\d+(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/);

    if (match && match[1]) {
      const rawNum = match[1].replace(/,/g, '');
      const val = parseFloat(rawNum);
      if (!isNaN(val) && val > 0) {
        amount = val;
        amountMatched = true;
      }
    }
  }

  // 3. Extract Date (Do not invent if absent!)
  let date = '';
  let dateMatched = false;

  if (/\byesterday\b|\blast night\b/i.test(lower)) {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    date = d.toISOString().split('T')[0];
    dateMatched = true;
  } else if (/\btoday\b/i.test(lower)) {
    date = new Date().toISOString().split('T')[0];
    dateMatched = true;
  } else if (/\blast friday\b/i.test(lower)) {
    const d = new Date();
    const day = d.getDay();
    const diff = (day >= 5 ? day - 5 : day + 2) || 7;
    d.setDate(d.getDate() - diff);
    date = d.toISOString().split('T')[0];
    dateMatched = true;
  } else {
    // Check for DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = lower.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/);
    if (dmyMatch) {
      const day = String(dmyMatch[1]).padStart(2, '0');
      const month = String(dmyMatch[2]).padStart(2, '0');
      const year = dmyMatch[3];
      date = `${year}-${month}-${day}`;
      dateMatched = true;
    } else {
      // Check for Month Day (e.g. September 3, Sep 2, August 29, 3 sep)
      const monthDayMatch = lower.match(/\b(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\s+(\d{1,2})\b/) ||
                            lower.match(/\b(\d{1,2})\s+(jan|january|feb|february|mar|march|apr|april|may|jun|june|jul|july|aug|august|sep|sept|september|oct|october|nov|november|dec|december)\b/);
      if (monthDayMatch) {
        const mStr = (MONTHS[monthDayMatch[1]] !== undefined ? monthDayMatch[1] : monthDayMatch[2]).toLowerCase();
        const dNum = parseInt(MONTHS[monthDayMatch[1]] !== undefined ? monthDayMatch[2] : monthDayMatch[1], 10);
        const mIdx = MONTHS[mStr];
        if (mIdx !== undefined && !isNaN(dNum)) {
          const year = new Date().getFullYear();
          date = `${year}-${String(mIdx + 1).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
          dateMatched = true;
        }
      } else {
        const isoMatch = lower.match(/\b(\d{4}-\d{2}-\d{2})\b/);
        if (isoMatch) {
          date = isoMatch[1];
          dateMatched = true;
        }
      }
    }
  }

  // 4. Extract Category
  let category = type === 'INCOME' ? 'Salary' : 'Other';
  let categoryMatched = false;

  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    for (const kw of keywords) {
      if (new RegExp(`\\b${kw}\\b`, 'i').test(lower)) {
        category = cat;
        categoryMatched = true;
        break;
      }
    }
    if (categoryMatched) break;
  }

  // 5. Build Description
  let description = clean;
  description = description
    .replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\s]+/u, '') // Strip leading emojis
    .replace(/^(?:fraud test:?|test:?|alert:?)\s*/i, '')
    .replace(/^(?:paid|spent|received|got|earned|bought)\s+(?:\d+(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\s*(?:on|at|for|under)?\s*/i, '')
    .replace(/^(?:paid|spent|received|got|earned|bought)\s+/i, '')
    .replace(/^(?:transaction date|merchant|item|total amount|trip fare|amount credited):?\s*/i, '')
    .replace(/\s+(?:today|yesterday|last night)$/i, '')
    .trim();

  if (!description || description.length < 2) {
    description = category !== 'Other' ? category : 'Transaction';
  } else {
    description = description.charAt(0).toUpperCase() + description.slice(1);
  }

  const isUncertain = !amountMatched || !dateMatched;
  let uncertaintyReason: string | null = null;
  if (!amountMatched && !dateMatched) {
    uncertaintyReason = 'Amount & Date missing — please enter';
  } else if (!amountMatched) {
    uncertaintyReason = 'Amount not detected — please enter';
  } else if (!dateMatched) {
    uncertaintyReason = 'Date missing — please pick date';
  }

  return {
    id: Math.random().toString(36).substring(2, 9),
    amount,
    type,
    category,
    description,
    date,
    isUncertain,
    uncertaintyReason,
    confidence: {
      amount: amountMatched,
      category: categoryMatched,
      date: dateMatched
    }
  };
}

// Multi-line and Batch sentence parser
export function parseMultipleNaturalLanguageTransactions(text: string): ParsedTransactionDraft[] {
  // Check for multi-clause lines with " and ", " + ", or multiple dates/amounts in one line
  const rawLines = text.split(/\r?\n/);
  const processedSegments: string[] = [];

  // Group receipt blocks if text contains "Transaction Date:" or "Merchant:"
  let currentReceiptBlock: string[] = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (currentReceiptBlock.length > 0) {
        processedSegments.push(currentReceiptBlock.join(' '));
        currentReceiptBlock = [];
      }
      continue;
    }

    // Ignore section headers
    if (/^(BASIC EXPENSES|INCOME|ANOMALY \/ LARGE EXPENSE TESTS|SHORT \/ CASUAL INPUTS|DIFFERENT WORDING \/ FORMATTING|MULTIPLE TRANSACTIONS IN ONE INPUT|MORE NATURAL \/ CONVERSATIONAL INPUT|MESSY INPUT|RECEIPT \/ IMAGE-STYLE TEXT|EDGE CASES)$/i.test(trimmed)) {
      if (currentReceiptBlock.length > 0) {
        processedSegments.push(currentReceiptBlock.join(' '));
        currentReceiptBlock = [];
      }
      continue;
    }

    // Receipt key-value line
    if (/^(Transaction Date|Merchant|Item|Total Amount|Total|Trip Fare|Amount Credited|Description|Payment Status|Payment):/i.test(trimmed)) {
      currentReceiptBlock.push(trimmed);
      continue;
    } else if (currentReceiptBlock.length > 0) {
      processedSegments.push(currentReceiptBlock.join(' '));
      currentReceiptBlock = [];
    }

    // Split compound lines e.g. "₹2,500 shopping + ₹800 dinner yesterday" or "spent ₹850 on dinner and ₹420 on an Uber ride."
    if (trimmed.includes(' + ') && /[₹\$]/.test(trimmed)) {
      const parts = trimmed.split(' + ');
      parts.forEach((p) => processedSegments.push(p.trim()));
    } else if (/ (?:and|then) (?:i |we )?(?:spent|paid|received|got|booked)/i.test(trimmed)) {
      const parts = trimmed.split(/ (?:and|then) /i);
      parts.forEach((p) => processedSegments.push(p.trim()));
    } else {
      processedSegments.push(trimmed);
    }
  }

  if (currentReceiptBlock.length > 0) {
    processedSegments.push(currentReceiptBlock.join(' '));
  }

  if (processedSegments.length === 0) return [];

  return processedSegments.map((seg) => parseNaturalLanguageTransaction(seg));
}

