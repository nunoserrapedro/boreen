/**
 * Portuguese-aware answer normalization and fuzzy matching engine for Voltinha.
 * Handles diacritics, common Portuguese prefixes/titles, geographic/venue prefixes,
 * singular/plural variants, preposition mismatches, aliases, surname disambiguation,
 * near-miss explanations, and typo-only "Quis dizer…?" suggestions.
 */

const GEO_VENUE_PREFIX_RE =
  /^(?:praia fluvial|praia|rio|serra|castelo|ilha|cabo|farol|ponte|estadio|lagoa|barragem|albufeira|mosteiro|convento|palacio|santuario|parque natural|parque nacional|reserva natural|estacao|quinta)(?:\s+(?:de|da|do|dos|das))?\s+/;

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

function singularizeWordPt(word) {
  if (word.length < 4) return word;
  if (word.endsWith('oes') || word.endsWith('aes') || word.endsWith('aos')) {
    return word.slice(0, -3) + 'ao';
  }
  if (word.endsWith('eis') && word.length >= 5) {
    return word.slice(0, -3) + 'el';
  }
  if (word.endsWith('ois') && word.length >= 5) {
    return word.slice(0, -3) + 'ol';
  }
  if (word.endsWith('ais') && word.length >= 5) {
    return word.slice(0, -3) + 'al';
  }
  if (word.endsWith('zes') && word.length >= 5) {
    return word.slice(0, -2);
  }
  if (word.endsWith('res') && word.length >= 5) {
    return word.slice(0, -2);
  }
  if (word.endsWith('ns') && word.length >= 5) {
    return word.slice(0, -2) + 'm';
  }
  if (word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('is')) {
    return word.slice(0, -1);
  }
  return word;
}

export function singularizePhrasePt(norm) {
  return norm
    .split(' ')
    .filter(Boolean)
    .map(singularizeWordPt)
    .join(' ');
}

function stripGeoPrefix(norm) {
  const stripped = norm.replace(GEO_VENUE_PREFIX_RE, '').trim();
  if (stripped && stripped !== norm && stripped.length >= 4) {
    return stripped;
  }
  return '';
}

function stripConnectors(norm) {
  const tokens = norm.split(' ').filter((t) => t && !['de', 'da', 'do', 'dos', 'das', 'e'].includes(t));
  if (tokens.length >= 2) {
    const joined = tokens.join(' ');
    if (joined.length >= 6) return joined;
  }
  return '';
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

function expandNormalizedVariants(rawText) {
  const set = new Set();
  if (!rawText) return set;

  const baseForms = [rawText];
  // Also index canonical name with parenthetical disambiguator removed, e.g. "Praia do Norte (Nazaré)" -> "Praia do Norte"
  const withoutParens = String(rawText).replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  if (withoutParens && withoutParens !== rawText) {
    baseForms.push(withoutParens);
  }

  for (const raw of baseForms) {
    const norm = normalizePt(raw);
    if (!norm) continue;
    set.add(norm);

    const sing = singularizePhrasePt(norm);
    if (sing) set.add(sing);

    const noGeo = stripGeoPrefix(norm);
    if (noGeo) {
      set.add(noGeo);
      const noGeoSing = singularizePhrasePt(noGeo);
      if (noGeoSing) set.add(noGeoSing);
    }

    const noConn = stripConnectors(norm);
    if (noConn) set.add(noConn);
  }

  return set;
}

function getAllForms(answer) {
  const all = new Set();
  for (const raw of [answer.name, ...(answer.aliases || [])]) {
    for (const v of expandNormalizedVariants(raw)) {
      all.add(v);
    }
  }
  return Array.from(all);
}

/**
 * Evaluates a user's submitted text against a single question's answer list.
 * Returns one of:
 *  - { status: 'matched', answer }
 *  - { status: 'disambiguate', message }
 *  - { status: 'near_miss', message }
 *  - { status: 'did_you_mean', suggestions: [string] }
 *  - { status: 'no_match' }
 */
export function matchAnswer(question, rawInput) {
  const norm = normalizePt(rawInput);
  if (!norm) {
    return { status: 'no_match' };
  }

  const inputVariants = Array.from(expandNormalizedVariants(rawInput));
  const answers = question.answers || [];

  // 1. Exact canonical, alias, geo-prefix, singular/plural, or connector-normalized match
  for (const ans of answers) {
    const forms = getAllForms(ans);
    if (inputVariants.some((v) => forms.includes(v))) {
      return { status: 'matched', answer: ans };
    }
  }

  // 2. Custom near-miss feedback (e.g. famous traps that don't qualify)
  if (Array.isArray(question.nearMisses)) {
    for (const nm of question.nearMisses) {
      const nmForms = new Set();
      for (const raw of [nm.text, ...(nm.aliases || [])]) {
        for (const v of expandNormalizedVariants(raw)) nmForms.add(v);
      }
      if (inputVariants.some((v) => nmForms.has(v))) {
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
      if (
        last === norm ||
        (secondLast &&
          secondLast === norm &&
          secondLast.length >= 4 &&
          !['de', 'da', 'do', 'dos', 'das', 'e'].includes(secondLast))
      ) {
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

  // 3.5 Smart phrase matching for multi-word answers (e.g. proverbs / sayings):
  // Allows typing just the well-known first half (e.g. "cão que ladra", "casa roubada", "de pequenino")
  // OR minor wording variations (e.g. "a cavalo dado não se olha ao dente", "depois de casa roubada trancas à porta").
  const inputWords = norm.split(' ').filter(Boolean);
  if (inputWords.length >= 2 && norm.length >= 8) {
    const STOP_WORDS = new Set([
      'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas',
      'de', 'da', 'do', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
      'ao', 'aos', 'e', 'ou', 'que', 'se', 'por', 'para', 'com', 'sem',
      'nao', 'mais', 'muito', 'muita', 'todo', 'toda', 'todos', 'todas',
      'ha', 'tem', 'sao', 'ser', 'esta', 'estao', 'foi', 'vai', 'vem',
    ]);
    const toContentWords = (str) =>
      singularizePhrasePt(str)
        .split(' ')
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

    const prefixMatches = [];
    for (const ans of answers) {
      const forms = getAllForms(ans);
      const isLongPhrase = forms.some((f) => f.split(' ').length >= 4);
      if (!isLongPhrase) continue;
      const hit = forms.some(
        (f) => f.startsWith(`${norm} `) || norm.startsWith(`${f} `)
      );
      if (hit) prefixMatches.push(ans);
    }
    if (prefixMatches.length === 1) {
      return { status: 'matched', answer: prefixMatches[0] };
    }
    if (prefixMatches.length > 1 && prefixMatches.length <= 3) {
      return {
        status: 'did_you_mean',
        suggestions: prefixMatches.map((a) => a.name),
      };
    }

    // Content-word overlap for wording variations of multi-word proverbs/sayings
    const inputContent = Array.from(new Set(toContentWords(norm)));
    if (inputContent.length >= 2) {
      let bestAns = null;
      let bestScore = 0;
      let tieCount = 0;

      for (const ans of answers) {
        const forms = getAllForms(ans);
        const isLongPhrase = forms.some((f) => f.split(' ').length >= 4);
        if (!isLongPhrase) continue;

        let ansBest = 0;
        for (const f of forms) {
          const formContent = Array.from(new Set(toContentWords(f)));
          if (formContent.length < 2) continue;
          const formSet = new Set(formContent);
          let shared = 0;
          for (const w of inputContent) {
            if (formSet.has(w)) {
              shared += 1;
            } else if (w.length >= 5) {
              // Forgive 1-char typo in a content word inside a proverb
              for (const fw of formContent) {
                if (fw.length >= 5 && Math.abs(fw.length - w.length) <= 1 && levenshtein(w, fw) <= 1) {
                  shared += 1;
                  break;
                }
              }
            }
          }
          const precision = shared / inputContent.length;
          const recall = shared / formContent.length;
          const ok =
            (shared >= 3 && precision >= 0.75 && recall >= 0.5) ||
            (shared >= 2 && inputContent.length === 2 && precision === 1 && recall >= 0.5 && norm.length >= 11);
          if (ok) {
            const score = shared + precision + recall;
            if (score > ansBest) ansBest = score;
          }
        }

        if (ansBest > bestScore) {
          bestScore = ansBest;
          bestAns = ans;
          tieCount = 1;
        } else if (ansBest > 0 && ansBest === bestScore) {
          tieCount += 1;
        }
      }

      if (bestAns && tieCount === 1) {
        return { status: 'matched', answer: bestAns };
      }
    }
  }

  // 4. Typo-only "Quis dizer…?" suggestions (skip pure numbers and very short words)
  if (norm.length >= 4 && !/^\d+$/.test(norm)) {
    const maxDist = norm.length <= 6 ? 1 : 2;
    const candidates = [];
    const seen = new Set();
    const checkInputs = [norm];
    const noGeoInput = stripGeoPrefix(norm);
    if (noGeoInput && noGeoInput.length >= 4) checkInputs.push(noGeoInput);

    for (const ans of answers) {
      let bestDist = Infinity;
      const forms = getAllForms(ans);
      for (const probe of checkInputs) {
        for (const form of forms) {
          if (Math.abs(form.length - probe.length) > maxDist) continue;
          if (form.length < 4) continue;
          const dist = levenshtein(probe, form);
          if (dist > 0 && dist <= maxDist && dist < bestDist) {
            if (form[0] === probe[0] || dist === 1 || probe.length >= 7) {
              bestDist = dist;
            }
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
