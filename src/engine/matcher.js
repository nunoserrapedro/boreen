/**
 * Portuguese-aware answer normalization and fuzzy matching engine for Terriola.
 * Handles diacritics, common Portuguese prefixes/titles, aliases, surname disambiguation,
 * near-miss explanations, and typo-only "Quis dizer…?" suggestions.
 */

export function normalizePt(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`´"“”«»()[\]{}.,!?;:/\\]/g, ' ')
    .replace(/[-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Normalize common Portuguese honorifics / saint prefixes
  s = s
    .replace(/\bnossa senhora\b/g, 'n sra')
    .replace(/\bn\s+sra\b/g, 'n sra')
    .replace(/\bsanto\b/g, 's')
    .replace(/\bsanta\b/g, 's')
    .replace(/\bsao\b/g, 's')
    .replace(/\bsto\b/g, 's')
    .replace(/\bsta\b/g, 's')
    .replace(/\bdom\b/g, 'd')
    .replace(/\bdona\b/g, 'd')
    .replace(/\bdr\b/g, '')
    .replace(/\bdra\b/g, '')
    .replace(/\bprof\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip leading definite/indefinite articles
  s = s.replace(/^(o|a|os|as|um|uma|uns|umas)\s+/, '').trim();
  return s;
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function getAllForms(answer) {
  const forms = [answer.name, ...(answer.aliases || [])];
  return forms.map((f) => normalizePt(f)).filter(Boolean);
}

/**
 * Evaluates a user's submitted text against a single question's answer list.
 * Returns one of:
 *  - { status: 'matched', answer }
 *  - { status: 'disambiguate', message }
 *  - { status: 'near_miss', message }
 *  - { status: 'did_you_mean', suggestions: [{ name, km }] }
 *  - { status: 'no_match' }
 */
export function matchAnswer(question, rawInput) {
  const norm = normalizePt(rawInput);
  if (!norm) {
    return { status: 'no_match' };
  }

  const answers = question.answers || [];

  // 1. Exact canonical or alias match
  for (const ans of answers) {
    const forms = getAllForms(ans);
    if (forms.includes(norm)) {
      return { status: 'matched', answer: ans };
    }
  }

  // 2. Custom near-miss feedback (e.g. famous traps that don't qualify)
  if (Array.isArray(question.nearMisses)) {
    for (const nm of question.nearMisses) {
      const nmForms = [nm.text, ...(nm.aliases || [])].map(normalizePt);
      if (nmForms.includes(norm)) {
        return { status: 'near_miss', message: nm.reason };
      }
    }
  }

  // 3. Surname-only matching for person questions (single-token input)
  if (question.isPerson && !norm.includes(' ') && norm.length >= 3) {
    const surnameMatches = [];
    for (const ans of answers) {
      const canonicalNorm = normalizePt(ans.name);
      const parts = canonicalNorm.split(' ').filter(Boolean);
      const last = parts[parts.length - 1];
      // Also check penultimate surname for compound Portuguese names if > 2 tokens
      const secondLast = parts.length >= 3 ? parts[parts.length - 2] : null;
      if (last === norm || (secondLast && secondLast === norm && secondLast.length >= 4 && !['de', 'da', 'do', 'dos', 'das', 'e'].includes(secondLast))) {
        surnameMatches.push(ans);
      }
    }
    if (surnameMatches.length === 1) {
      return { status: 'matched', answer: surnameMatches[0] };
    }
    if (surnameMatches.length > 1) {
      return {
        status: 'disambiguate',
        message: 'Há mais do que uma pessoa com esse apelido — escreve o primeiro nome também!',
      };
    }
  }

  // 4. Typo-only "Quis dizer…?" suggestions (skip pure numbers and very short words)
  if (norm.length >= 4 && !/^\d+$/.test(norm)) {
    const maxDist = norm.length <= 6 ? 1 : 2;
    const candidates = [];
    const seen = new Set();

    for (const ans of answers) {
      let bestDist = Infinity;
      for (const form of getAllForms(ans)) {
        if (Math.abs(form.length - norm.length) > maxDist) continue;
        // Avoid false positives on short distinct words
        if (form.length < 4) continue;
        const dist = levenshtein(norm, form);
        if (dist > 0 && dist <= maxDist && dist < bestDist) {
          // Ensure at least first letter matches OR strong overlap (avoid suggesting completely different words)
          if (form[0] === norm[0] || dist === 1 || norm.length >= 7) {
            bestDist = dist;
          }
        }
      }
      if (bestDist <= maxDist && !seen.has(ans.name)) {
        seen.add(ans.name);
        candidates.push({ name: ans.name, dist: bestDist });
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist || a.name.localeCompare(b.name, 'pt'));
      return {
        status: 'did_you_mean',
        suggestions: candidates.slice(0, 3).map((c) => c.name),
      };
    }
  }

  return { status: 'no_match' };
}
