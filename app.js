/* Hanzi Lens — Zero-Backend Static PWA for Chinese Interlinear Reading & Screenshot OCR */
(function () {
  "use strict";

  // ---------- Storage Keys & State ----------
  const LS_KEY = "hanzilens_api_key";
  const LS_MODEL = "hanzilens_model";
  const LS_MODEL_V2 = "hanzilens_model_v2_migrated";
  const LS_PREFS = "hanzilens_prefs";
  const LS_VOCAB = "hanzilens_vocab";
  const LS_HISTORY = "hanzilens_history";

  const DEFAULT_MODEL = "gemini-3.5-flash-lite";
  let initialModel = localStorage.getItem(LS_MODEL) || DEFAULT_MODEL;
  if (!localStorage.getItem(LS_MODEL_V2)) {
    if (initialModel.startsWith("gemini-2.")) {
      initialModel = DEFAULT_MODEL;
      localStorage.setItem(LS_MODEL, initialModel);
    }
    localStorage.setItem(LS_MODEL_V2, "1");
  }

  const state = {
    apiKey: localStorage.getItem(LS_KEY) || "",
    model: initialModel,
    prefs: Object.assign(
      {
        pinyin: true,
        primary: "simp", // 'simp' | 'trad'
        altDiff: true,
        gloss: true,
        english: true,
        quiz: false,
        imgMode: "split", // 'split' | 'overlay'
        overlayEn: false,
        wideImage: false,
      },
      safeJsonParse(localStorage.getItem(LS_PREFS), {})
    ),
    vocab: safeJsonParse(localStorage.getItem(LS_VOCAB), []),
    history: safeJsonParse(localStorage.getItem(LS_HISTORY), []),
    doc: null, // { title, imageDataUrl, thumbDataUrl, blocks: [...] }
    activeBlockIdx: null,
    dragOffsets: {}, // { blockIdx: { dxPct, dyPct } }
    inspectedWord: null,
  };

  function safeJsonParse(str, fallback) {
    if (!str) return fallback;
    try {
      return JSON.parse(str) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function savePrefs() {
    localStorage.setItem(LS_PREFS, JSON.stringify(state.prefs));
  }

  // ---------- OpenCC (cn <-> tw) + Offline Fallback Table ----------
  let ccToTw = null;
  let ccToCn = null;
  let ccToTwPhrase = null;

  // Compact offline fallback pairs if CDN hasn't finished loading
  const FALLBACK_S2T = {
    汉: "漢", 字: "字", 简: "簡", 繁: "繁", 设: "設", 计: "計", 电: "電", 源: "源",
    软: "軟", 硬: "硬", 件: "件", 工: "工", 程: "程", 师: "師", 车: "車", 规: "規",
    级: "級", 碳: "碳", 化: "化", 硅: "硅", 逆: "逆", 变: "變", 器: "器", 驱: "驅",
    动: "動", 栅: "柵", 极: "極", 测: "測", 试: "試", 双: "雙", 脉: "脈", 冲: "衝",
    热: "熱", 管: "管", 理: "理", 仿: "仿", 真: "真", 验: "驗", 证: "證", 团: "團",
    队: "隊", 协: "協", 优: "優", 质: "質", 量: "量", 产: "產", 开: "開", 发: "發",
    现: "現", 实: "實", 践: "踐", 专: "專", 业: "業", 识: "識", 经: "經", 历: "歷",
    负: "負", 责: "責", 系: "系", 统: "統", 构: "構", 架: "架", 选: "選", 型: "型",
    环: "環", 境: "境", 标: "標", 准: "準", 满: "滿", 要: "要", 求: "求", 创: "創",
    新: "新", 能: "能", 源: "源", 汽: "汽", 主: "主", 机: "機", 厂: "廠", 红: "紅",
    书: "書", 种: "種", 探: "探", 店: "店", 手: "手", 咖: "咖", 啡: "啡", 周: "週",
    末: "末", 充: "充", 处: "處", 踩: "踩", 雷: "雷", 超: "超", 喝: "喝", 推: "推",
    荐: "薦", 浓: "濃", 郁: "郁", 香: "香", 气: "氣", 甜: "甜", 点: "點", 铁: "鐵",
    拿: "拿", 美: "美", 式: "式", 价: "價", 格: "格", 环: "環", 静: "靜", 适: "適",
    合: "合", 看: "看", 买: "買", 卖: "賣", 东: "東", 西: "西", 这: "這", 个: "個",
    们: "們", 来: "來", 时: "時", 间: "間", 会: "會", 说: "說", 话: "話", 吃: "吃",
    饭: "飯", 面: "麵", 汤: "湯", 鸡: "雞", 猪: "豬", 鱼: "魚", 菜: "菜", 号: "號",
    码: "碼", 钱: "錢", 块: "塊", 国: "國", 语: "語", 学: "學", 习: "習", 读: "讀",
    写: "寫", 听: "聽", 见: "見", 觉: "覺", 得: "得", 对: "對", 错: "錯", 难: "難",
    易: "易", 长: "長", 短: "短", 高: "高", 低: "低", 强: "強", 弱: "弱", 压: "壓",
    流: "流", 频: "頻", 率: "率", 功: "功", 效: "效", 损: "損", 耗: "耗", 导: "導",
    通: "通", 关: "關", 断: "斷", 温: "溫", 度: "度", 散: "散", 板: "板", 图: "圖",
    线: "線", 路: "路", 容: "容", 感: "感", 阻: "阻", 磁: "磁", 芯: "芯", 封: "封",
    装: "裝", 可: "可", 靠: "靠", 性: "性", 寿: "壽", 命: "命", 障: "障", 诊: "診",
    保: "保", 护: "護", 过: "過", 欠: "欠", 短: "短", 软: "軟", 体: "體", 湾: "灣",
    台: "臺", 铁: "鐵", 路: "路", 站: "站", 门: "門", 户: "戶", 窗: "窗", 楼: "樓"
  };
  const FALLBACK_T2S = {};
  for (const [s, t] of Object.entries(FALLBACK_S2T)) {
    if (s !== t) FALLBACK_T2S[t] = s;
  }

  function initOpenCC() {
    if (ccToTw && ccToCn) return true;
    if (window.OpenCC && typeof window.OpenCC.Converter === "function") {
      try {
        ccToTw = window.OpenCC.Converter({ from: "cn", to: "tw" });
        ccToCn = window.OpenCC.Converter({ from: "tw", to: "cn" });
        ccToTwPhrase = window.OpenCC.Converter({ from: "cn", to: "twp" });
        return true;
      } catch (err) {
        console.warn("OpenCC init warning:", err);
      }
    }
    return false;
  }

  function toSimpStr(str) {
    initOpenCC();
    if (ccToCn) return ccToCn(str);
    return [...str].map((c) => FALLBACK_T2S[c] || c).join("");
  }

  function toTradStr(str) {
    initOpenCC();
    if (ccToTw) return ccToTw(str);
    return [...str].map((c) => FALLBACK_S2T[c] || c).join("");
  }

  function toTwPhraseStr(str) {
    initOpenCC();
    const simp = toSimpStr(str);
    if (ccToTwPhrase) return ccToTwPhrase(simp);
    return toTradStr(simp);
  }

  // Returns { simpChars: string[], tradChars: string[], simpWord: string, tradWord: string, twPhrase: string }
  function getDualScriptWord(rawWord) {
    const rawChars = [...rawWord];
    const simpCandidate = toSimpStr(rawWord);
    const hasOriginalTrad = simpCandidate !== rawWord;

    let simpChars;
    let tradChars;

    if (hasOriginalTrad) {
      tradChars = rawChars;
      const sc = [...simpCandidate];
      simpChars = sc.length === rawChars.length ? sc : rawChars.map((c) => [...toSimpStr(c)][0] || c);
    } else {
      simpChars = rawChars;
      const tc = [...toTradStr(rawWord)];
      tradChars = tc.length === rawChars.length ? tc : rawChars.map((c) => [...toTradStr(c)][0] || c);
    }

    const simpWord = simpChars.join("");
    const tradWord = tradChars.join("");
    const twPhrase = toTwPhraseStr(simpWord);
    return { simpChars, tradChars, simpWord, tradWord, twPhrase };
  }

  // ---------- Pinyin Alignment Helper ----------
  const HAN_RE = /\p{Script=Han}/u;
  const PUNCT_ONLY_RE = /^[，。！？；：、“”‘’（）【】《》〈〉—…·～,\.!?;:\-\(\)\[\]\{\}"'`/\\|+\s]+$/u;

  // Fallback splitter if LLM concatenates 2+ syllables without spaces (e.g. "shèjì" -> ["shè", "jì"])
  function splitConcatenatedPinyin(rawPy, targetCount) {
    const clean = rawPy.trim();
    if (!clean) return [];
    const bySpace = clean.split(/\s+/).filter(Boolean);
    if (bySpace.length >= targetCount || targetCount <= 1) return bySpace;

    const syllRe = /(?:zh|ch|sh|[bpmfdtnlgkhjqxzcsryw])?(?:[a-züāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+(?:ng|n|r)?)/giu;
    const expanded = [];
    for (const part of bySpace) {
      const matches = part.match(syllRe);
      if (matches && matches.length > 1) expanded.push(...matches);
      else expanded.push(part);
    }
    return expanded;
  }

  function buildWordTokens(wordObj) {
    const z = String(wordObj.z || "");
    const p = String(wordObj.p || "").trim();
    const g = String(wordObj.g || "").trim();
    const n = String(wordObj.n || "").trim();
    const isPunct = PUNCT_ONLY_RE.test(z) || (!z.trim());

    const { simpChars, tradChars, simpWord, tradWord, twPhrase } = getDualScriptWord(z);
    const hanIndices = [];
    simpChars.forEach((ch, idx) => {
      if (HAN_RE.test(ch) || HAN_RE.test(tradChars[idx])) hanIndices.push(idx);
    });

    // Keep embedded English/numeric phrases (e.g. "Tucson", "Science Olympiad", "800V") intact as one token
    if (hanIndices.length === 0 && !isPunct) {
      return {
        raw: z,
        simpWord: z,
        tradWord: z,
        twPhrase: z,
        pinyin: p,
        gloss: g,
        note: n,
        isPunct: false,
        chars: [{ simp: z, trad: z, py: p, isHan: false }],
      };
    }

    const syllables = splitConcatenatedPinyin(p, hanIndices.length);
    let pyCursor = 0;

    const chars = simpChars.map((sCh, idx) => {
      const tCh = tradChars[idx] || sCh;
      const isHan = HAN_RE.test(sCh) || HAN_RE.test(tCh);
      let py = "";
      if (isHan) {
        if (hanIndices.length === 1 && syllables.length > 1) {
          py = syllables.join(" ");
        } else {
          py = syllables[pyCursor] || "";
          pyCursor++;
        }
      }
      return { simp: sCh, trad: tCh, py, isHan };
    });

    return {
      raw: z,
      simpWord,
      tradWord,
      twPhrase,
      pinyin: p,
      gloss: g,
      note: n,
      isPunct,
      chars,
    };
  }

  // ---------- Gemini REST API Integration (Compact Pipe Token Schema) ----------
  function makeResponseSchema(isImage) {
    const blockProps = {
      role: {
        type: "STRING",
        description: "Either 'heading' or 'body'.",
      },
      en: {
        type: "STRING",
        description: "Natural, idiomatic English translation of this entire block/sentence.",
      },
      w: {
        type: "ARRAY",
        description:
          "Word-by-word tokens in exact source order. Format Chinese words as '漢字|pīn yīn|gloss' (or '漢字|pīn yīn|gloss|note' for slang/technical/idiom notes). For punctuation or English words, output just the token string (e.g. '，' or 'Tucson').",
        items: { type: "STRING" },
      },
    };
    const requiredFields = ["en", "w"];

    if (isImage) {
      blockProps.box_2d = {
        type: "ARRAY",
        description: "2D bounding box [ymin, xmin, ymax, xmax] normalized 0-1000 around this Chinese text region.",
        items: { type: "INTEGER" },
      };
      requiredFields.push("box_2d");
    }

    return {
      type: "OBJECT",
      properties: {
        title: {
          type: "STRING",
          description: "Short 3-7 word English title summarizing the content.",
        },
        blocks: {
          type: "ARRAY",
          description: "Ordered reading blocks (sentences, paragraphs, chat bubbles, or distinct OCR regions).",
          items: {
            type: "OBJECT",
            properties: blockProps,
            required: requiredFields,
          },
        },
      },
      required: ["title", "blocks"],
    };
  }

  const SYSTEM_PROMPT_BASE = `You are an expert Mandarin Chinese linguistics & technical reading assistant.
Segment Chinese text into natural multi-character words (plus separate tokens for punctuation or embedded English phrases/numbers like Tucson, Science Olympiad, PCB, 800V).
Output each item in "w" using compact pipe format:
- Chinese word: "漢字|pīn yīn|gloss" (or "漢字|pīn yīn|gloss|note" ONLY when a note helps explain slang, idioms, Taiwan vs Mainland vocab, or engineering/medical terms).
- Punctuation or English/numbers: output just the literal token (e.g. "，" or "！" or "Tucson").
Rules:
1. Preserve 100% of original source characters in exact order (keep Traditional as Traditional, Simplified as Simplified).
2. Pinyin must be lowercase with tone marks, space-separated 1 syllable per Hanzi (e.g. "小提琴|xiǎo tí qín|violin"). Apply context-correct polyphone readings (行/长/得/重/樂/彈) and spoken sandhi for 一 (yí/yì) and 不 (bú).
3. Keep "gloss" ultra-concise (1-3 words in Chinese word order; use "~" for structural 的, "(done)" for 了). Never put "|" inside gloss or note.`;

  function parseCompactWordItem(item) {
    if (item && typeof item === "object") return item;
    const str = String(item ?? "");
    if (!str.includes("|")) {
      return { z: str, p: "", g: "", n: "" };
    }
    const parts = str.split("|");
    return {
      z: parts[0] || "",
      p: (parts[1] || "").trim(),
      g: (parts[2] || "").trim(),
      n: parts.slice(3).join(" ").trim(),
    };
  }

  function normalizeParsedDoc(parsed) {
    if (!parsed || typeof parsed !== "object") return { title: "", blocks: [] };
    const blocks = (Array.isArray(parsed.blocks) ? parsed.blocks : []).map((b) => {
      const rawList = Array.isArray(b.w) ? b.w : (Array.isArray(b.words) ? b.words : []);
      return {
        role: b.role || "body",
        box_2d: b.box_2d,
        en: b.en || "",
        words: rawList.map(parseCompactWordItem).filter((w) => w.z !== ""),
      };
    });
    return {
      title: parsed.title || "",
      blocks,
      truncated: Boolean(parsed.truncated),
    };
  }

  // Parses JSON and salvages complete blocks if output was ever truncated at MAX_TOKENS
  function parseOrSalvageJson(rawText, finishReason) {
    const cleaned = String(rawText || "")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "");

    try {
      return JSON.parse(cleaned);
    } catch (parseErr) {
      // Attempt salvage of complete block objects inside "blocks": [ ... ]
      const titleMatch = cleaned.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      const title = titleMatch ? JSON.parse(`"${titleMatch[1]}"`) : "Partial Translation";
      const blocksKeyIdx = cleaned.indexOf('"blocks"');
      const arrStart = blocksKeyIdx >= 0 ? cleaned.indexOf("[", blocksKeyIdx) : -1;

      const salvagedBlocks = [];
      if (arrStart >= 0) {
        let depth = 0;
        let objStart = -1;
        let inStr = false;
        let esc = false;
        for (let i = arrStart + 1; i < cleaned.length; i++) {
          const ch = cleaned[i];
          if (inStr) {
            if (esc) esc = false;
            else if (ch === "\\") esc = true;
            else if (ch === '"') inStr = false;
            continue;
          }
          if (ch === '"') {
            inStr = true;
          } else if (ch === "{") {
            if (depth === 0) objStart = i;
            depth++;
          } else if (ch === "}") {
            depth--;
            if (depth === 0 && objStart >= 0) {
              const slice = cleaned.slice(objStart, i + 1);
              try {
                salvagedBlocks.push(JSON.parse(slice));
              } catch {
                // skip malformed block
              }
              objStart = -1;
            }
          }
        }
      }

      if (salvagedBlocks.length > 0) {
        return { title, blocks: salvagedBlocks, truncated: true };
      }
      const reasonNote = finishReason ? ` (finishReason: ${finishReason})` : "";
      throw new Error(`Model returned incomplete JSON${reasonNote}: ${parseErr.message}`);
    }
  }

  async function geminiGenerate(parts, extraInstruction, opts = {}) {
    const { isImage = false, allowAutoUpgrade = true, maxTokens = 16384 } = opts;
    if (!state.apiKey) {
      openModal("settingsModal");
      throw new Error("Please paste your free Google AI Studio API key first.");
    }

    const model = state.model || DEFAULT_MODEL;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(state.apiKey)}`;

    const generationConfig = {
      temperature: 0.2,
      maxOutputTokens: maxTokens,
      responseMimeType: "application/json",
      responseSchema: makeResponseSchema(isImage),
    };
    if (model.includes("3.5-flash") || model.includes("3-flash")) {
      generationConfig.thinkingConfig = { thinkingLevel: "MINIMAL" };
    }

    const body = {
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT_BASE + (extraInstruction ? "\n" + extraInstruction : "") }],
      },
      contents: [{ role: "user", parts }],
      generationConfig,
    };

    let res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    // Fallback if a model rejects thinkingLevel or 16384 maxOutputTokens
    if (res.status === 400) {
      const errText = await res.clone().text();
      if (/thinking|maxOutputTokens|max_output_tokens/i.test(errText)) {
        delete body.generationConfig.thinkingConfig;
        body.generationConfig.maxOutputTokens = 8192;
        res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      }
    }

    if (!res.ok) {
      let msg = `Gemini API HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        msg = errJson?.error?.message || msg;
      } catch {
        // ignore parse failure
      }

      // Self-heal if Google retires a model and recommends a replacement (e.g. models/gemini-3.5-flash-lite)
      if (allowAutoUpgrade && /no longer available|deprecated|not found/i.test(msg)) {
        const suggested = msg.match(/models\/(gemini-[a-z0-9.\-]+)/i);
        const nextModel = suggested ? suggested[1] : (model !== DEFAULT_MODEL ? DEFAULT_MODEL : null);
        if (nextModel && nextModel !== model) {
          state.model = nextModel;
          localStorage.setItem(LS_MODEL, nextModel);
          return geminiGenerate(parts, extraInstruction, { isImage, allowAutoUpgrade: false, maxTokens });
        }
      }

      throw new Error(msg);
    }

    const data = await res.json();
    const candidate = data?.candidates?.[0];
    const partsOut = candidate?.content?.parts || [];
    // Pick the non-thought text part if model emits multiple parts
    const textPart = partsOut.find((p) => typeof p.text === "string" && !p.thought) || partsOut[0];
    const rawText = textPart?.text;
    if (!rawText) {
      const reason = candidate?.finishReason || data?.promptFeedback?.blockReason || "empty";
      throw new Error(`No output text from Gemini (${reason}).`);
    }

    const parsed = parseOrSalvageJson(rawText, candidate?.finishReason);
    return normalizeParsedDoc(parsed);
  }

  // Split pasted text by paragraph / ~200-char chunks so each call stays small & renders in ~1.5s
  function chunkChineseText(text, maxLen = 200) {
    const paragraphs = text
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const chunks = [];
    for (const para of paragraphs) {
      if (para.length <= maxLen) {
        chunks.push(para);
      } else {
        const sentences = para.match(/[^。！？；\n]+[。！？；”’）]?/g) || [para];
        let sub = "";
        for (const s of sentences) {
          if ((sub + s).length > maxLen && sub) {
            chunks.push(sub);
            sub = s;
          } else {
            sub += s;
          }
        }
        if (sub) chunks.push(sub);
      }
    }
    return chunks;
  }

  async function translateTextFlow(rawText) {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const chunks = chunkChineseText(trimmed, 200);
    showStatus(`Translating text (${chunks.length > 1 ? `paragraph 1/${chunks.length}` : "analyzing"})...`, false);

    try {
      state.activeBlockIdx = null;
      state.dragOffsets = {};
      state.doc = {
        title: "Translating...",
        imageDataUrl: null,
        thumbDataUrl: null,
        blocks: [],
      };

      for (let i = 0; i < chunks.length; i++) {
        if (chunks.length > 1) {
          showStatus(`Translating section ${i + 1} of ${chunks.length}...`, false);
        }
        const parsed = await geminiGenerate(
          [{ text: `Segment and translate this Chinese text:\n\n${chunks[i]}` }],
          "Break into 1-3 natural sentence blocks. Do NOT omit any characters or sentences.",
          { isImage: false }
        );

        if (i === 0 && parsed.title) {
          state.doc.title = parsed.title;
        }
        if (Array.isArray(parsed.blocks)) {
          state.doc.blocks.push(...parsed.blocks);
        }
        renderDocument();
      }

      saveToHistory(state.doc);
      hideStatus();
    } catch (err) {
      showStatus(`Error: ${err.message}`, true);
    }
  }

  // Client-side image resize + JPEG compression (<canvas>) for instant upload
  function compressImageFile(blob, maxDim = 1560, quality = 0.86) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const base64 = dataUrl.split(",")[1];

        // Small thumbnail for localStorage history
        const tScale = Math.min(1, 280 / Math.max(w, h));
        const tCanvas = document.createElement("canvas");
        tCanvas.width = Math.max(1, Math.round(w * tScale));
        tCanvas.height = Math.max(1, Math.round(h * tScale));
        tCanvas.getContext("2d").drawImage(canvas, 0, 0, tCanvas.width, tCanvas.height);
        const thumbDataUrl = tCanvas.toDataURL("image/jpeg", 0.65);

        resolve({ dataUrl, thumbDataUrl, base64, mimeType: "image/jpeg", width: w, height: h });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not decode image file."));
      };
      img.src = url;
    });
  }

  async function translateImageFlow(blob) {
    showStatus("Compressing & scanning Chinese text regions in screenshot...", false);
    try {
      const imgData = await compressImageFile(blob);
      showStatus("Extracting bounding boxes, Pinyin & word glosses via Gemini Vision...", false);

      const parsed = await geminiGenerate(
        [
          {
            inline_data: {
              mime_type: imgData.mimeType,
              data: imgData.base64,
            },
          },
          {
            text: "Detect all meaningful Chinese text blocks in this screenshot/photo in top-to-bottom reading order. Return tight 2D bounding boxes [ymin, xmin, ymax, xmax] (0-1000 scale) and full word-by-word Pinyin + English gloss segmentation.",
          },
        ],
        "IMAGE OCR RULES: Group adjacent lines belonging to the same short sentence, title, menu item, or chat bubble into clean blocks (usually 1-2 lines per block so bounding boxes fit tightly). Skip irrelevant phone status bar icons (battery/time/5G) unless essential. Every block MUST include an accurate box_2d [ymin, xmin, ymax, xmax] normalized 0-1000.",
        { isImage: true }
      );

      state.dragOffsets = {};
      state.activeBlockIdx = parsed.blocks && parsed.blocks.length > 0 ? 0 : null;
      state.doc = {
        title: parsed.title || "Screenshot Translation",
        imageDataUrl: imgData.dataUrl,
        thumbDataUrl: imgData.thumbDataUrl,
        blocks: Array.isArray(parsed.blocks) ? parsed.blocks : [],
      };

      renderDocument();
      saveToHistory(state.doc);
      hideStatus();
    } catch (err) {
      showStatus(`Error: ${err.message}`, true);
    }
  }

  // ---------- Rendering Engine ----------
  const elWorkspace = document.getElementById("workspace");
  const elDocTitle = document.getElementById("docTitle");
  const elReaderStream = document.getElementById("readerStream");
  const elSourceImg = document.getElementById("sourceImg");
  const elBboxLayer = document.getElementById("bboxLayer");

  function applyPrefClasses() {
    document.body.classList.toggle("hide-py", !state.prefs.pinyin);
    document.body.classList.toggle("hide-alt", !state.prefs.altDiff);
    document.body.classList.toggle("hide-gl", !state.prefs.gloss);
    document.body.classList.toggle("hide-en", !state.prefs.english);
    document.body.classList.toggle("quiz-mode", !!state.prefs.quiz);

    document.getElementById("togPinyin").classList.toggle("on", state.prefs.pinyin);
    const btnPrim = document.getElementById("togPrimary");
    btnPrim.textContent = state.prefs.primary === "simp" ? "Primary: 简" : "Primary: 繁";
    btnPrim.classList.add("on");

    document.getElementById("togAlt").classList.toggle("on", state.prefs.altDiff);
    document.getElementById("togGloss").classList.toggle("on", state.prefs.gloss);
    document.getElementById("togEnglish").classList.toggle("on", state.prefs.english);
    document.getElementById("togQuiz").classList.toggle("on", state.prefs.quiz);

    document.getElementById("btnImgModeSplit").classList.toggle("on", state.prefs.imgMode === "split");
    document.getElementById("btnImgModeOverlay").classList.toggle("on", state.prefs.imgMode === "overlay");
    const btnOvEn = document.getElementById("btnOverlayEn");
    const btnResetDrag = document.getElementById("btnResetDrag");
    btnOvEn.style.display = state.prefs.imgMode === "overlay" ? "" : "none";
    btnResetDrag.style.display = state.prefs.imgMode === "overlay" ? "" : "none";
    btnOvEn.classList.toggle("on", state.prefs.overlayEn);

    const btnWide = document.getElementById("btnWideImage");
    btnWide.classList.toggle("on", state.prefs.wideImage);
    elWorkspace.classList.toggle("wide-image", !!state.prefs.wideImage);
  }

  function isVocabSaved(simpWord) {
    return state.vocab.some((v) => v.simp === simpWord);
  }

  function createWordElement(token) {
    const wEl = document.createElement("span");
    wEl.className = "word" + (token.isPunct ? " punct" : "");
    if (!token.isPunct && isVocabSaved(token.simpWord)) {
      wEl.classList.add("saved");
    }

    const charsWrap = document.createElement("span");
    charsWrap.className = "chars";

    for (const c of token.chars) {
      const chEl = document.createElement("span");
      chEl.className = "ch";

      const pyEl = document.createElement("span");
      pyEl.className = "py";
      pyEl.textContent = c.py || "";

      const hzEl = document.createElement("span");
      hzEl.className = "hz";
      const primaryChar = state.prefs.primary === "simp" ? c.simp : c.trad;
      const oppositeChar = state.prefs.primary === "simp" ? c.trad : c.simp;
      hzEl.textContent = primaryChar;

      const altEl = document.createElement("span");
      const differs = c.simp !== c.trad;
      altEl.className = "alt" + (differs ? "" : " same");
      altEl.textContent = differs ? oppositeChar : (c.isHan ? "·" : "");

      chEl.appendChild(pyEl);
      chEl.appendChild(hzEl);
      chEl.appendChild(altEl);
      charsWrap.appendChild(chEl);
    }

    const glEl = document.createElement("span");
    glEl.className = "gl";
    glEl.textContent = token.isPunct ? "" : (token.gloss || "\u00a0");

    wEl.appendChild(charsWrap);
    wEl.appendChild(glEl);

    if (!token.isPunct) {
      wEl.addEventListener("click", (e) => {
        e.stopPropagation();
        openWordPopover(token, wEl);
      });
    }
    return wEl;
  }

  function buildZhLineElement(block) {
    const zhLine = document.createElement("div");
    zhLine.className = "zh-line";
    const words = Array.isArray(block.words) ? block.words : [];
    for (const wObj of words) {
      const token = buildWordTokens(wObj);
      zhLine.appendChild(createWordElement(token));
    }
    return zhLine;
  }

  function getBlockPlainChinese(block) {
    const words = Array.isArray(block.words) ? block.words : [];
    return words
      .map((w) => {
        const dual = getDualScriptWord(String(w.z || ""));
        return state.prefs.primary === "simp" ? dual.simpWord : dual.tradWord;
      })
      .join("");
  }

  function renderDocument() {
    applyPrefClasses();
    if (!state.doc) return;

    elDocTitle.textContent = state.doc.title || "Chinese Reader";
    const hasImage = Boolean(state.doc.imageDataUrl);
    elWorkspace.classList.toggle("has-image", hasImage);

    // Render Reader Stream
    elReaderStream.innerHTML = "";
    state.doc.blocks.forEach((block, idx) => {
      const card = document.createElement("article");
      card.className =
        "block-card" +
        (block.role === "heading" ? " heading" : "") +
        (state.activeBlockIdx === idx ? " active" : "");
      card.dataset.idx = String(idx);

      if (hasImage || state.doc.blocks.length > 1) {
        const meta = document.createElement("div");
        meta.className = "block-meta";

        const badge = document.createElement("span");
        badge.className = "block-badge";
        badge.textContent = hasImage ? `#${idx + 1} · Locate on image` : `#${idx + 1}`;
        badge.addEventListener("click", (e) => {
          e.stopPropagation();
          selectBlock(idx, { scrollCard: false });
        });

        const speakBtn = document.createElement("button");
        speakBtn.className = "pill-sm";
        speakBtn.textContent = "🔊";
        speakBtn.title = "Speak this sentence";
        speakBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          speakChinese(getBlockPlainChinese(block), state.prefs.primary === "trad" ? "zh-TW" : "zh-CN");
        });

        meta.appendChild(badge);
        meta.appendChild(speakBtn);
        card.appendChild(meta);
      }

      card.appendChild(buildZhLineElement(block));

      if (block.en) {
        const enEl = document.createElement("div");
        enEl.className = "en-line";
        enEl.textContent = block.en;
        enEl.addEventListener("click", (e) => {
          if (state.prefs.quiz) {
            e.stopPropagation();
            card.classList.toggle("reveal");
          }
        });
        card.appendChild(enEl);
      }

      card.addEventListener("click", () => {
        if (hasImage) selectBlock(idx, { scrollCard: false });
      });

      elReaderStream.appendChild(card);
    });

    // Render Image & Bounding Boxes if screenshot/photo
    if (hasImage) {
      if (elSourceImg.src !== state.doc.imageDataUrl) {
        elSourceImg.onload = () => renderImageOverlays();
        elSourceImg.src = state.doc.imageDataUrl;
      } else {
        renderImageOverlays();
      }
    } else {
      elBboxLayer.innerHTML = "";
    }
  }

  function clampBox(box) {
    if (!Array.isArray(box) || box.length < 4) return null;
    let [ymin, xmin, ymax, xmax] = box.map((n) => Number(n) || 0);
    ymin = Math.max(0, Math.min(990, ymin));
    xmin = Math.max(0, Math.min(990, xmin));
    ymax = Math.max(ymin + 12, Math.min(1000, ymax));
    xmax = Math.max(xmin + 16, Math.min(1000, xmax));
    return [ymin, xmin, ymax, xmax];
  }

  function renderImageOverlays() {
    elBboxLayer.innerHTML = "";
    if (!state.doc || !state.doc.imageDataUrl) return;

    const blocks = state.doc.blocks || [];
    if (state.prefs.imgMode === "split") {
      blocks.forEach((block, idx) => {
        const box = clampBox(block.box_2d);
        if (!box) return;
        const [ymin, xmin, ymax, xmax] = box;

        const marker = document.createElement("div");
        marker.className = "bbox-marker" + (state.activeBlockIdx === idx ? " active" : "");
        marker.style.top = `${ymin / 10}%`;
        marker.style.left = `${xmin / 10}%`;
        marker.style.height = `${(ymax - ymin) / 10}%`;
        marker.style.width = `${(xmax - xmin) / 10}%`;

        const num = document.createElement("span");
        num.className = "bbox-num";
        num.textContent = String(idx + 1);
        marker.appendChild(num);

        marker.addEventListener("click", (e) => {
          e.stopPropagation();
          if (state.activeBlockIdx === idx && elBboxLayer.querySelector(".floating-callout")) {
            state.activeBlockIdx = null;
            renderImageOverlays();
            highlightActiveCard(null, false);
          } else {
            selectBlock(idx, { scrollCard: true });
          }
        });

        elBboxLayer.appendChild(marker);
      });

      // Render Anchored Floating Callout for active block
      if (state.activeBlockIdx !== null && blocks[state.activeBlockIdx]) {
        const activeBlock = blocks[state.activeBlockIdx];
        const box = clampBox(activeBlock.box_2d);
        if (box) {
          const [ymin, , ymax] = box;
          const callout = document.createElement("div");
          callout.className = "floating-callout";
          if (ymax > 660) {
            callout.style.bottom = `${Math.max(2, 100 - ymin / 10 + 1.2)}%`;
          } else {
            callout.style.top = `${Math.min(92, ymax / 10 + 1.2)}%`;
          }

          const bar = document.createElement("div");
          bar.className = "callout-bar";

          const label = document.createElement("strong");
          label.style.color = "var(--acc)";
          label.textContent = `Region #${state.activeBlockIdx + 1} of ${blocks.length}`;

          const nav = document.createElement("div");
          nav.style.display = "flex";
          nav.style.gap = "4px";

          const btnPrev = document.createElement("button");
          btnPrev.className = "pill-sm";
          btnPrev.textContent = "◀";
          btnPrev.disabled = state.activeBlockIdx <= 0;
          btnPrev.addEventListener("click", (e) => {
            e.stopPropagation();
            if (state.activeBlockIdx > 0) selectBlock(state.activeBlockIdx - 1, { scrollCard: true });
          });

          const btnNext = document.createElement("button");
          btnNext.className = "pill-sm";
          btnNext.textContent = "▶";
          btnNext.disabled = state.activeBlockIdx >= blocks.length - 1;
          btnNext.addEventListener("click", (e) => {
            e.stopPropagation();
            if (state.activeBlockIdx < blocks.length - 1) selectBlock(state.activeBlockIdx + 1, { scrollCard: true });
          });

          const btnSpeak = document.createElement("button");
          btnSpeak.className = "pill-sm";
          btnSpeak.textContent = "🔊";
          btnSpeak.addEventListener("click", (e) => {
            e.stopPropagation();
            speakChinese(getBlockPlainChinese(activeBlock), state.prefs.primary === "trad" ? "zh-TW" : "zh-CN");
          });

          const btnClose = document.createElement("button");
          btnClose.className = "pill-sm";
          btnClose.textContent = "✕";
          btnClose.addEventListener("click", (e) => {
            e.stopPropagation();
            state.activeBlockIdx = null;
            renderImageOverlays();
            highlightActiveCard(null, false);
          });

          nav.append(btnPrev, btnNext, btnSpeak, btnClose);
          bar.append(label, nav);
          callout.appendChild(bar);
          callout.appendChild(buildZhLineElement(activeBlock));

          if (activeBlock.en) {
            const enEl = document.createElement("div");
            enEl.className = "en-line";
            enEl.textContent = activeBlock.en;
            callout.appendChild(enEl);
          }

          callout.addEventListener("click", (e) => e.stopPropagation());
          elBboxLayer.appendChild(callout);
        }
      }
    } else {
      // Mode 2: On-Image Squeeze Overlay Pills (Draggable!)
      const stageRect = elSourceImg.getBoundingClientRect();
      const stageH = stageRect.height || 520;

      blocks.forEach((block, idx) => {
        const box = clampBox(block.box_2d);
        if (!box) return;
        const [ymin, xmin, ymax, xmax] = box;
        const offset = state.dragOffsets[idx] || { dxPct: 0, dyPct: 0 };

        const pill = document.createElement("div");
        pill.className = "overlay-pill" + (state.activeBlockIdx === idx ? " active" : "");

        const topPct = ymin / 10 + offset.dyPct;
        const leftPct = xmin / 10 + offset.dxPct;
        const boxWidthPct = (xmax - xmin) / 10;
        const boxHeightPx = ((ymax - ymin) / 1000) * stageH;

        pill.style.top = `${topPct}%`;
        pill.style.left = `${leftPct}%`;
        pill.style.minWidth = `${Math.min(96, boxWidthPct)}%`;
        pill.style.maxWidth = `${Math.min(98, Math.max(boxWidthPct + 14, 38))}%`;

        // Auto-fit font size inside squeezed region
        const estFontPx = Math.max(10.5, Math.min(18, boxHeightPx * 0.48));
        pill.style.fontSize = `${estFontPx.toFixed(1)}px`;

        const rubyLine = document.createElement("div");
        rubyLine.className = "overlay-ruby-line";

        const words = Array.isArray(block.words) ? block.words : [];
        for (const wObj of words) {
          const token = buildWordTokens(wObj);
          for (const c of token.chars) {
            const cSpan = document.createElement("span");
            cSpan.className = "ov-ch";

            if (c.py) {
              const pySpan = document.createElement("span");
              pySpan.className = "ov-py";
              pySpan.textContent = c.py;
              cSpan.appendChild(pySpan);
            }

            const hzSpan = document.createElement("span");
            hzSpan.className = "ov-hz";
            const prim = state.prefs.primary === "simp" ? c.simp : c.trad;
            const opp = state.prefs.primary === "simp" ? c.trad : c.simp;
            hzSpan.textContent = prim;
            cSpan.appendChild(hzSpan);

            if (c.simp !== c.trad) {
              const altSpan = document.createElement("span");
              altSpan.className = "ov-alt";
              altSpan.textContent = opp;
              cSpan.appendChild(altSpan);
            }

            rubyLine.appendChild(cSpan);
          }
        }
        pill.appendChild(rubyLine);

        if (state.prefs.overlayEn && block.en) {
          const enDiv = document.createElement("div");
          enDiv.className = "ov-en";
          enDiv.textContent = block.en;
          pill.appendChild(enDiv);
        }

        makeOverlayDraggable(pill, idx);
        elBboxLayer.appendChild(pill);
      });
    }
  }

  function makeOverlayDraggable(pill, idx) {
    let startX = 0;
    let startY = 0;
    let startDx = 0;
    let startDy = 0;
    let moved = false;

    pill.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      pill.setPointerCapture(e.pointerId);
      startX = e.clientX;
      startY = e.clientY;
      const cur = state.dragOffsets[idx] || { dxPct: 0, dyPct: 0 };
      startDx = cur.dxPct;
      startDy = cur.dyPct;
      moved = false;
    });

    pill.addEventListener("pointermove", (e) => {
      if (!pill.hasPointerCapture(e.pointerId)) return;
      const dxPx = e.clientX - startX;
      const dyPx = e.clientY - startY;
      if (Math.abs(dxPx) > 4 || Math.abs(dyPx) > 4) moved = true;
      if (!moved) return;

      const rect = elSourceImg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dxPct = startDx + (dxPx / rect.width) * 100;
      const dyPct = startDy + (dyPx / rect.height) * 100;
      state.dragOffsets[idx] = { dxPct, dyPct };

      const box = clampBox(state.doc.blocks[idx].box_2d);
      if (box) {
        pill.style.top = `${box[0] / 10 + dyPct}%`;
        pill.style.left = `${box[1] / 10 + dxPct}%`;
      }
    });

    pill.addEventListener("pointerup", (e) => {
      if (pill.hasPointerCapture(e.pointerId)) {
        pill.releasePointerCapture(e.pointerId);
      }
      if (!moved) {
        selectBlock(idx, { scrollCard: true });
      }
    });
  }

  function highlightActiveCard(idx, scrollCard) {
    const cards = elReaderStream.querySelectorAll(".block-card");
    cards.forEach((c, i) => c.classList.toggle("active", i === idx));
    if (scrollCard && idx !== null && cards[idx]) {
      cards[idx].scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function selectBlock(idx, opts = { scrollCard: true }) {
    state.activeBlockIdx = idx;
    highlightActiveCard(idx, opts.scrollCard);
    renderImageOverlays();
  }

  // ---------- Word Popover & Native Mandarin TTS ----------
  const elWordPop = document.getElementById("wordPopover");

  function openWordPopover(token, anchorEl) {
    state.inspectedWord = token;
    const primaryWord = state.prefs.primary === "simp" ? token.simpWord : token.tradWord;
    document.getElementById("wpHanzi").textContent = primaryWord;

    let scriptLine = `简: ${token.simpWord}  ·  繁(TW): ${token.tradWord}`;
    if (token.twPhrase && token.twPhrase !== token.tradWord) {
      scriptLine += `  ·  TW usage: ${token.twPhrase}`;
    }
    document.getElementById("wpScripts").textContent = scriptLine;
    document.getElementById("wpPinyin").textContent = token.pinyin || "";
    document.getElementById("wpGloss").textContent = token.gloss || "(no gloss)";

    const noteEl = document.getElementById("wpNote");
    if (token.note) {
      noteEl.textContent = token.note;
      noteEl.style.display = "block";
    } else {
      noteEl.style.display = "none";
    }

    const saved = isVocabSaved(token.simpWord);
    const btnSave = document.getElementById("wpSave");
    btnSave.textContent = saved ? "★ Saved" : "⭐ Save";
    btnSave.classList.toggle("on", saved);

    elWordPop.classList.add("open");
    const r = anchorEl.getBoundingClientRect();
    const popW = Math.min(340, window.innerWidth - 24);
    let left = Math.max(12, Math.min(r.left, window.innerWidth - popW - 12));
    let top = r.bottom + 8;
    if (top + 210 > window.innerHeight) {
      top = Math.max(12, r.top - 210);
    }
    elWordPop.style.left = `${left}px`;
    elWordPop.style.top = `${top}px`;
  }

  function closeWordPopover() {
    elWordPop.classList.remove("open");
    state.inspectedWord = null;
  }

  function speakChinese(text, lang = "zh-CN") {
    if (!("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const match =
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("zh"));
    if (match) u.voice = match;
    window.speechSynthesis.speak(u);
  }

  // ---------- Vocabulary & History ----------
  function updateVocabBadge() {
    document.getElementById("vocabCount").textContent = String(state.vocab.length);
  }

  function toggleSaveWord(token) {
    const idx = state.vocab.findIndex((v) => v.simp === token.simpWord);
    if (idx >= 0) {
      state.vocab.splice(idx, 1);
    } else {
      state.vocab.unshift({
        simp: token.simpWord,
        trad: token.tradWord,
        twPhrase: token.twPhrase,
        pinyin: token.pinyin,
        gloss: token.gloss,
        note: token.note,
        added: new Date().toISOString().slice(0, 10),
      });
    }
    localStorage.setItem(LS_VOCAB, JSON.stringify(state.vocab));
    updateVocabBadge();
    renderDocument();
  }

  function renderVocabList() {
    const wrap = document.getElementById("vocabList");
    if (state.vocab.length === 0) {
      wrap.innerHTML = `<p class="hint">No saved words yet. Tap any Chinese word in the reader and tap <b>⭐ Save</b>.</p>`;
      return;
    }
    wrap.innerHTML = "";
    state.vocab.forEach((v, idx) => {
      const row = document.createElement("div");
      row.className = "list-item";
      const info = document.createElement("div");
      const diffLabel = v.simp !== v.trad ? ` (${v.trad})` : "";
      info.innerHTML = `<strong>${escapeHtml(v.simp)}${escapeHtml(diffLabel)}</strong> · <span style="color:var(--acc)">${escapeHtml(v.pinyin)}</span> — ${escapeHtml(v.gloss)}`;
      const actions = document.createElement("div");
      actions.style.display = "flex";
      actions.style.gap = "5px";

      const spk = document.createElement("button");
      spk.className = "pill-sm";
      spk.textContent = "🔊";
      spk.addEventListener("click", () => speakChinese(v.simp, "zh-CN"));

      const del = document.createElement("button");
      del.className = "pill-sm";
      del.textContent = "✕";
      del.addEventListener("click", () => {
        state.vocab.splice(idx, 1);
        localStorage.setItem(LS_VOCAB, JSON.stringify(state.vocab));
        updateVocabBadge();
        renderVocabList();
        renderDocument();
      });

      actions.append(spk, del);
      row.append(info, actions);
      wrap.appendChild(row);
    });
  }

  function saveToHistory(doc) {
    if (!doc || !doc.blocks || doc.blocks.length === 0) return;
    const entry = {
      id: Date.now(),
      date: new Date().toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }),
      title: doc.title,
      imageDataUrl: doc.thumbDataUrl || null,
      isThumb: Boolean(doc.thumbDataUrl),
      blocks: doc.blocks,
    };
    state.history.unshift(entry);
    state.history = state.history.slice(0, 18);
    try {
      localStorage.setItem(LS_HISTORY, JSON.stringify(state.history));
    } catch {
      // If quota exceeded, trim older items
      state.history = state.history.slice(0, 8);
      try {
        localStorage.setItem(LS_HISTORY, JSON.stringify(state.history));
      } catch {
        // ignore
      }
    }
  }

  function renderHistoryList() {
    const wrap = document.getElementById("historyList");
    if (state.history.length === 0) {
      wrap.innerHTML = `<p class="hint">No recent translations yet.</p>`;
      return;
    }
    wrap.innerHTML = "";
    state.history.forEach((h) => {
      const row = document.createElement("div");
      row.className = "list-item";
      row.style.cursor = "pointer";
      const tag = h.imageDataUrl ? "📷 " : "✍️ ";
      row.innerHTML = `<div><strong>${tag}${escapeHtml(h.title || "Untitled")}</strong><div class="hint">${escapeHtml(h.date)} · ${h.blocks.length} blocks</div></div>`;
      const openBtn = document.createElement("button");
      openBtn.className = "pill-sm";
      openBtn.textContent = "Open";
      row.appendChild(openBtn);
      row.addEventListener("click", () => {
        state.doc = {
          title: h.title,
          imageDataUrl: h.imageDataUrl,
          thumbDataUrl: h.imageDataUrl,
          blocks: h.blocks,
        };
        state.activeBlockIdx = h.imageDataUrl ? 0 : null;
        state.dragOffsets = {};
        closeModal("historyModal");
        renderDocument();
      });
      wrap.appendChild(row);
    });
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ---------- Status & Modals ----------
  function showStatus(msg, isError) {
    const bar = document.getElementById("statusBar");
    const spin = document.getElementById("statusSpinner");
    bar.classList.add("visible");
    bar.classList.toggle("error", Boolean(isError));
    spin.style.display = isError ? "none" : "block";
    document.getElementById("statusText").textContent = msg;
  }

  function hideStatus() {
    document.getElementById("statusBar").classList.remove("visible", "error");
  }

  function openModal(id) {
    document.getElementById(id).classList.add("open");
  }

  function closeModal(id) {
    document.getElementById(id).classList.remove("open");
  }

  function updateKeyIndicator() {
    document.getElementById("keyDot").classList.toggle("ok", Boolean(state.apiKey));
  }

  // ---------- Clipboard & Drag-and-Drop Handlers ----------
  async function handlePasteButton() {
    if (!navigator.clipboard) {
      document.getElementById("composer").classList.remove("hidden");
      document.getElementById("textInput").focus();
      showStatus("Press Ctrl+V (or long-press Paste) inside the text box.", false);
      return;
    }
    try {
      if (navigator.clipboard.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith("image/"));
          if (imgType) {
            const blob = await item.getType(imgType);
            await translateImageFlow(blob);
            return;
          }
        }
        for (const item of items) {
          if (item.types.includes("text/plain")) {
            const blob = await item.getType("text/plain");
            const txt = await blob.text();
            if (txt.trim()) {
              document.getElementById("textInput").value = txt;
              await translateTextFlow(txt);
              return;
            }
          }
        }
      }
      const fallbackTxt = await navigator.clipboard.readText();
      if (fallbackTxt && fallbackTxt.trim()) {
        document.getElementById("textInput").value = fallbackTxt;
        await translateTextFlow(fallbackTxt);
        return;
      }
      showStatus("Clipboard looks empty — copy a Chinese screenshot or text first.", true);
    } catch {
      // Safari / browser fallback: open composer so user can tap native Paste bubble
      document.getElementById("composer").classList.remove("hidden");
      const ta = document.getElementById("textInput");
      ta.focus();
      showStatus("Browser asked for manual paste: press Ctrl+V anywhere (works for screenshots too) or tap Paste in the box.", false);
    }
  }

  // ---------- Built-in Instant Demos (Zero API Key Needed to Preview) ----------
  const DEMO_JOB_POST = {
    title: "Demo: 新能源汽车碳化硅主驱逆变器硬件专家 (EV SiC Inverter Lead)",
    imageDataUrl: null,
    thumbDataUrl: null,
    blocks: [
      {
        role: "heading",
        en: "Automotive SiC Traction Inverter Hardware Lead — Position Responsibilities",
        words: [
          { z: "新能源", p: "xīn néng yuán", g: "new energy (EV)" },
          { z: "汽车", p: "qì chē", g: "automotive" },
          { z: "碳化硅", p: "tàn huà guī", g: "SiC", n: "Silicon Carbide (Mainland: 碳化硅; Taiwan regional term: 碳化矽 tàn huà xī)" },
          { z: "主驱", p: "zhǔ qū", g: "main traction" },
          { z: "逆变器", p: "nì biàn qì", g: "inverter", n: "Power electronics DC-AC traction inverter" },
          { z: "硬件", p: "yìng jiàn", g: "hardware", n: "Mainland: 硬件; Taiwan regional term: 硬體 (yìng tǐ)" },
          { z: "专家", p: "zhuān jiā", g: "specialist" },
        ],
      },
      {
        role: "body",
        en: "1. Lead 800V SiC MOSFET power-stage and isolated gate-driver schematic design, WCCA, and double-pulse testing.",
        words: [
          { z: "1.", p: "", g: "" },
          { z: "负责", p: "fù zé", g: "lead / own" },
          { z: "800V", p: "", g: "" },
          { z: "功率级", p: "gōng lǜ jí", g: "power stage" },
          { z: "与", p: "yǔ", g: "and" },
          { z: "隔离", p: "gé lí", g: "isolated" },
          { z: "栅极", p: "zhà jí", g: "gate", n: "MOSFET/IGBT gate terminal (often pronounced shān jí or zhà jí in EE)" },
          { z: "驱动", p: "qū dòng", g: "driver" },
          { z: "电路", p: "diàn lù", g: "circuit" },
          { z: "设计", p: "shè jì", g: "design" },
          { z: "、", p: "", g: "" },
          { z: "最坏情况", p: "zuì huài qíng kuàng", g: "worst-case (WCCA)" },
          { z: "分析", p: "fēn xī", g: "analysis" },
          { z: "及", p: "jí", g: "and" },
          { z: "双脉冲", p: "shuāng mài chōng", g: "double-pulse", n: "Double-Pulse Test (DPT) for switching loss & overshoot characterization" },
          { z: "测试", p: "cè shì", g: "testing" },
          { z: "。", p: "", g: "" },
        ],
      },
      {
        role: "body",
        en: "2. Optimize DC-link busbar stray inductance, EMC performance, and thermal dissipation to meet automotive AEC-Q / ISO 26262 standards.",
        words: [
          { z: "2.", p: "", g: "" },
          { z: "优化", p: "yōu huà", g: "optimize" },
          { z: "母线", p: "mǔ xiàn", g: "DC-link busbar" },
          { z: "杂散", p: "zá sàn", g: "stray / parasitic" },
          { z: "电感", p: "diàn gǎn", g: "inductance" },
          { z: "、", p: "", g: "" },
          { z: "电磁兼容", p: "diàn cí jiān róng", g: "EMC" },
          { z: "与", p: "yǔ", g: "and" },
          { z: "散热", p: "sàn rè", g: "heat dissipation" },
          { z: "表现", p: "biǎo xiàn", g: "performance" },
          { z: "，", p: "", g: "" },
          { z: "满足", p: "mǎn zú", g: "meet" },
          { z: "车规级", p: "chē guī jí", g: "automotive-grade" },
          { z: "可靠性", p: "kě kào xìng", g: "reliability" },
          { z: "要求", p: "yāo qiú", g: "requirements" },
          { z: "。", p: "", g: "" },
        ],
      },
    ],
  };

  function generateDemoScreenshotDataUrl() {
    const W = 720;
    const H = 920;
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d");

    // App card background (Xiaohongshu-style post screenshot)
    ctx.fillStyle = "#faf8f5";
    ctx.fillRect(0, 0, W, H);

    // Top social header bar
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, 76);
    ctx.fillStyle = "#ff2442";
    ctx.beginPath();
    ctx.arc(46, 38, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#222";
    ctx.font = 'bold 24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("小紅書 · 週末探店筆記", 78, 46);

    // Hero café photo illustration card
    const grad = ctx.createLinearGradient(28, 92, W - 28, 420);
    grad.addColorStop(0, "#3b2c24");
    grad.addColorStop(1, "#6f4e37");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(28, 92, W - 56, 320, 18);
    ctx.fill();

    // Decorative latte cup inside photo
    ctx.fillStyle = "#efe6dc";
    ctx.beginPath();
    ctx.arc(540, 260, 78, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8d5b3c";
    ctx.beginPath();
    ctx.arc(540, 260, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f7efe6";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(540, 265, 26, 0.2, Math.PI - 0.2);
    ctx.stroke();

    // Sticker text overlaid right inside the photo (just like Little Red Book!)
    ctx.fillStyle = "rgba(255, 248, 236, 0.94)";
    ctx.beginPath();
    ctx.roundRect(54, 132, 368, 66, 12);
    ctx.fill();
    ctx.fillStyle = "#2b1d14";
    ctx.font = 'bold 31px "PingFang TC", "Microsoft JhengHei", sans-serif';
    ctx.fillText("台北手沖咖啡完全不踩雷", 70, 176);

    ctx.fillStyle = "rgba(255, 36, 66, 0.92)";
    ctx.beginPath();
    ctx.roundRect(54, 224, 304, 56, 10);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = 'bold 26px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("桂花拿铁超好喝！必点", 70, 261);

    // Post caption section below photo
    ctx.fillStyle = "#1d1d1b";
    ctx.font = 'bold 29px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("安静适合看书，插座也很多", 36, 474);

    ctx.fillStyle = "#3a3a36";
    ctx.font = '25px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("老板自己烘焙豆子，香气特别浓郁。", 36, 538);
    ctx.fillText("老婆说这家的传统手工甜点也很正宗！", 36, 594);

    // Comment box at bottom
    ctx.fillStyle = "#f0ede6";
    ctx.beginPath();
    ctx.roundRect(28, 650, W - 56, 226, 14);
    ctx.fill();

    ctx.fillStyle = "#6b6b66";
    ctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("评论区 (2)", 48, 688);

    ctx.fillStyle = "#222";
    ctx.font = '24px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.fillText("阿凯：被你种草了，下周带家人去试试！", 48, 748);
    ctx.fillText("店长回复：欢迎光临，早来不用排队哦～", 48, 818);

    return c.toDataURL("image/jpeg", 0.9);
  }

  function loadDemoScreenshot() {
    const imgUrl = generateDemoScreenshotDataUrl();
    state.dragOffsets = {};
    state.activeBlockIdx = 1;
    state.doc = {
      title: "Demo Screenshot: 小红书探店笔记 (Mixed 繁/简 + Slang)",
      imageDataUrl: imgUrl,
      thumbDataUrl: imgUrl,
      blocks: [
        {
          role: "heading",
          box_2d: [18, 105, 62, 415],
          en: "Little Red Book · Weekend Café Hopping Notes",
          words: [
            { z: "小紅書", p: "xiǎo hóng shū", g: "Little Red Book", n: "Xiaohongshu (RED) — popular Chinese lifestyle/review app; written here in Traditional" },
            { z: "·", p: "", g: "" },
            { z: "週末", p: "zhōu mò", g: "weekend" },
            { z: "探店", p: "tàn diàn", g: "shop-scouting", n: "Xiaohongshu slang: visiting & reviewing a new café/restaurant" },
            { z: "筆記", p: "bǐ jì", g: "notes / post" },
          ],
        },
        {
          role: "heading",
          box_2d: [143, 75, 215, 586],
          en: "Taipei pour-over coffee — zero disappointments!",
          words: [
            { z: "台北", p: "tái běi", g: "Taipei" },
            { z: "手沖", p: "shǒu chōng", g: "pour-over", n: "Hand-brewed filter coffee (Traditional 沖 vs Simplified 冲)" },
            { z: "咖啡", p: "kā fēi", g: "coffee" },
            { z: "完全", p: "wán quán", g: "completely" },
            { z: "不踩雷", p: "bù cǎi léi", g: "no landmines → can't go wrong", n: "Very common Xiaohongshu slang: 踩雷 = step on a landmine (buy a dud / bad restaurant)" },
          ],
        },
        {
          role: "heading",
          box_2d: [243, 75, 305, 498],
          en: "The osmanthus latte is super delicious! Must-order.",
          words: [
            { z: "桂花", p: "guì huā", g: "osmanthus" },
            { z: "拿铁", p: "ná tiě", g: "latte" },
            { z: "超", p: "chāo", g: "super" },
            { z: "好喝", p: "hǎo hē", g: "tasty (drink)" },
            { z: "！", p: "", g: "" },
            { z: "必点", p: "bì diǎn", g: "must-order" },
          ],
        },
        {
          role: "heading",
          box_2d: [480, 48, 528, 545],
          en: "Quiet and great for reading, with plenty of power outlets too.",
          words: [
            { z: "安静", p: "ān jìng", g: "quiet" },
            { z: "适合", p: "shì hé", g: "suitable for" },
            { z: "看书", p: "kàn shū", g: "read books" },
            { z: "，", p: "", g: "" },
            { z: "插座", p: "chā zuò", g: "power outlets" },
            { z: "也", p: "yě", g: "also" },
            { z: "很多", p: "hěn duō", g: "very many" },
          ],
        },
        {
          role: "body",
          box_2d: [555, 48, 600, 622],
          en: "The owner roasts the beans in-house; the aroma is especially rich.",
          words: [
            { z: "老板", p: "lǎo bǎn", g: "owner / boss" },
            { z: "自己", p: "zì jǐ", g: "oneself" },
            { z: "烘焙", p: "hōng bèi", g: "roasts" },
            { z: "豆子", p: "dòu zi", g: "beans" },
            { z: "，", p: "", g: "" },
            { z: "香气", p: "xiāng qì", g: "aroma" },
            { z: "特别", p: "tè bié", g: "especially" },
            { z: "浓郁", p: "nóng yù", g: "rich / full-bodied" },
            { z: "。", p: "", g: "" },
          ],
        },
        {
          role: "body",
          box_2d: [615, 48, 660, 675],
          en: "My wife says their traditional handmade desserts are super authentic too!",
          words: [
            { z: "老婆", p: "lǎo pó", g: "wife (informal)" },
            { z: "说", p: "shuō", g: "says" },
            { z: "这家", p: "zhè jiā", g: "this shop" },
            { z: "的", p: "de", g: "~" },
            { z: "传统", p: "chuán tǒng", g: "traditional" },
            { z: "手工", p: "shǒu gōng", g: "handmade" },
            { z: "甜点", p: "tián diǎn", g: "desserts" },
            { z: "也", p: "yě", g: "also" },
            { z: "很", p: "hěn", g: "very" },
            { z: "正宗", p: "zhèng zōng", g: "authentic" },
            { z: "！", p: "", g: "" },
          ],
        },
        {
          role: "body",
          box_2d: [782, 64, 828, 700],
          en: "Akai: You totally sold me on this—taking the family to try it next week!",
          words: [
            { z: "阿凯", p: "ā kǎi", g: "Akai" },
            { z: "：", p: "", g: "" },
            { z: "被", p: "bèi", g: "by" },
            { z: "你", p: "nǐ", g: "you" },
            { z: "种草", p: "zhòng cǎo", g: "plant grass → sold on it", n: "Core Xiaohongshu slang: 种草 = make someone want to buy/visit something (opposite: 拔草)" },
            { z: "了", p: "le", g: "(state)" },
            { z: "，", p: "", g: "" },
            { z: "下周", p: "xià zhōu", g: "next week" },
            { z: "带", p: "dài", g: "bring" },
            { z: "家人", p: "jiā rén", g: "family" },
            { z: "去", p: "qù", g: "go" },
            { z: "试试", p: "shì shi", g: "give a try" },
            { z: "！", p: "", g: "" },
          ],
        },
        {
          role: "body",
          box_2d: [858, 64, 902, 705],
          en: "Manager reply: Welcome! Come early and you won't have to wait in line~",
          words: [
            { z: "店长", p: "diàn zhǎng", g: "store manager" },
            { z: "回复", p: "huí fù", g: "reply" },
            { z: "：", p: "", g: "" },
            { z: "欢迎光临", p: "huān yíng guāng lín", g: "welcome (to shop)" },
            { z: "，", p: "", g: "" },
            { z: "早", p: "zǎo", g: "early" },
            { z: "来", p: "lái", g: "come" },
            { z: "不用", p: "bú yòng", g: "no need to" },
            { z: "排队", p: "pái duì", g: "line up" },
            { z: "哦", p: "o", g: "(friendly)" },
            { z: "～", p: "", g: "" },
          ],
        },
      ],
    };
    renderDocument();
  }

  // ---------- Event Wiring ----------
  function bindEvents() {
    // Action Row
    document.getElementById("btnPaste").addEventListener("click", handlePasteButton);

    document.getElementById("fileInput").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) translateImageFlow(f);
      e.target.value = "";
    });

    document.getElementById("btnToggleText").addEventListener("click", () => {
      const comp = document.getElementById("composer");
      comp.classList.toggle("hidden");
      if (!comp.classList.contains("hidden")) {
        document.getElementById("textInput").focus();
      }
    });

    document.getElementById("btnClearText").addEventListener("click", () => {
      document.getElementById("textInput").value = "";
      document.getElementById("textInput").focus();
    });

    document.getElementById("btnTranslateText").addEventListener("click", () => {
      translateTextFlow(document.getElementById("textInput").value);
    });

    document.getElementById("textInput").addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        translateTextFlow(e.target.value);
      }
    });

    // Global Ctrl+V paste (works anywhere on page for screenshots OR text!)
    window.addEventListener("paste", (e) => {
      const activeTag = document.activeElement && document.activeElement.tagName;
      const inInput = activeTag === "INPUT" || activeTag === "TEXTAREA";

      const items = e.clipboardData && e.clipboardData.items;
      if (items) {
        for (const item of items) {
          if (item.type && item.type.startsWith("image/")) {
            e.preventDefault();
            const file = item.getAsFile();
            if (file) translateImageFlow(file);
            return;
          }
        }
      }

      if (!inInput) {
        const txt = e.clipboardData && e.clipboardData.getData("text/plain");
        if (txt && txt.trim()) {
          e.preventDefault();
          document.getElementById("textInput").value = txt;
          translateTextFlow(txt);
        }
      }
    });

    // Global Drag & Drop for screenshots
    const dropOv = document.getElementById("dropOverlay");
    let dragDepth = 0;
    window.addEventListener("dragenter", (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files")) {
        dragDepth++;
        dropOv.classList.add("active");
      }
    });
    window.addEventListener("dragleave", () => {
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) dropOv.classList.remove("active");
    });
    window.addEventListener("dragover", (e) => e.preventDefault());
    window.addEventListener("drop", (e) => {
      e.preventDefault();
      dragDepth = 0;
      dropOv.classList.remove("active");
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file && file.type.startsWith("image/")) {
        translateImageFlow(file);
      }
    });

    // Demos
    document.getElementById("btnDemoImg").addEventListener("click", () => {
      hideStatus();
      loadDemoScreenshot();
    });
    document.getElementById("btnDemoText").addEventListener("click", () => {
      hideStatus();
      state.activeBlockIdx = null;
      state.doc = JSON.parse(JSON.stringify(DEMO_JOB_POST));
      renderDocument();
    });

    // Layer Toggles
    document.getElementById("togPinyin").addEventListener("click", () => {
      state.prefs.pinyin = !state.prefs.pinyin;
      savePrefs();
      applyPrefClasses();
    });
    document.getElementById("togPrimary").addEventListener("click", () => {
      state.prefs.primary = state.prefs.primary === "simp" ? "trad" : "simp";
      savePrefs();
      renderDocument();
    });
    document.getElementById("togAlt").addEventListener("click", () => {
      state.prefs.altDiff = !state.prefs.altDiff;
      savePrefs();
      applyPrefClasses();
    });
    document.getElementById("togGloss").addEventListener("click", () => {
      state.prefs.gloss = !state.prefs.gloss;
      savePrefs();
      applyPrefClasses();
    });
    document.getElementById("togEnglish").addEventListener("click", () => {
      state.prefs.english = !state.prefs.english;
      savePrefs();
      applyPrefClasses();
    });
    document.getElementById("togQuiz").addEventListener("click", () => {
      state.prefs.quiz = !state.prefs.quiz;
      savePrefs();
      applyPrefClasses();
    });

    // Image Mode Controls
    document.getElementById("btnImgModeSplit").addEventListener("click", () => {
      state.prefs.imgMode = "split";
      savePrefs();
      applyPrefClasses();
      renderImageOverlays();
    });
    document.getElementById("btnImgModeOverlay").addEventListener("click", () => {
      state.prefs.imgMode = "overlay";
      savePrefs();
      applyPrefClasses();
      renderImageOverlays();
    });
    document.getElementById("btnOverlayEn").addEventListener("click", () => {
      state.prefs.overlayEn = !state.prefs.overlayEn;
      savePrefs();
      applyPrefClasses();
      renderImageOverlays();
    });
    document.getElementById("btnResetDrag").addEventListener("click", () => {
      state.dragOffsets = {};
      renderImageOverlays();
    });
    document.getElementById("btnWideImage").addEventListener("click", () => {
      state.prefs.wideImage = !state.prefs.wideImage;
      savePrefs();
      applyPrefClasses();
      setTimeout(renderImageOverlays, 50);
    });

    // Document Utilities
    document.getElementById("btnSpeakAll").addEventListener("click", () => {
      if (!state.doc) return;
      const allZh = state.doc.blocks.map(getBlockPlainChinese).join("。");
      speakChinese(allZh, state.prefs.primary === "trad" ? "zh-TW" : "zh-CN");
    });

    document.getElementById("btnCopyPlain").addEventListener("click", async () => {
      if (!state.doc) return;
      const lines = state.doc.blocks.map((b) => `${getBlockPlainChinese(b)}\n${b.en || ""}`);
      await navigator.clipboard.writeText(lines.join("\n\n"));
      const btn = document.getElementById("btnCopyPlain");
      btn.textContent = "Copied!";
      setTimeout(() => (btn.textContent = "Copy Text"), 1200);
    });

    // Word Popover Actions
    document.getElementById("wpClose").addEventListener("click", closeWordPopover);
    document.getElementById("wpSpeakCN").addEventListener("click", () => {
      if (state.inspectedWord) speakChinese(state.inspectedWord.simpWord, "zh-CN");
    });
    document.getElementById("wpSpeakTW").addEventListener("click", () => {
      if (state.inspectedWord) speakChinese(state.inspectedWord.tradWord, "zh-TW");
    });
    document.getElementById("wpSave").addEventListener("click", () => {
      if (!state.inspectedWord) return;
      toggleSaveWord(state.inspectedWord);
      const saved = isVocabSaved(state.inspectedWord.simpWord);
      const btn = document.getElementById("wpSave");
      btn.textContent = saved ? "★ Saved" : "⭐ Save";
      btn.classList.toggle("on", saved);
    });
    document.getElementById("wpCopy").addEventListener("click", async () => {
      if (!state.inspectedWord) return;
      const w = state.inspectedWord;
      await navigator.clipboard.writeText(`${w.simpWord} (${w.tradWord}) [${w.pinyin}] — ${w.gloss}`);
      closeWordPopover();
    });

    document.addEventListener("click", (e) => {
      if (elWordPop.classList.contains("open") && !elWordPop.contains(e.target)) {
        closeWordPopover();
      }
    });

    // Settings Modal
    document.getElementById("btnSettings").addEventListener("click", () => {
      document.getElementById("apiKeyInput").value = state.apiKey;
      const sel = document.getElementById("modelSelect");
      if (!Array.from(sel.options).some((o) => o.value === state.model)) {
        const opt = document.createElement("option");
        opt.value = state.model;
        opt.textContent = state.model;
        sel.appendChild(opt);
      }
      sel.value = state.model;
      document.getElementById("keyTestResult").textContent = "";
      openModal("settingsModal");
    });

    document.getElementById("btnSaveSettings").addEventListener("click", () => {
      state.apiKey = document.getElementById("apiKeyInput").value.trim();
      state.model = document.getElementById("modelSelect").value;
      if (state.apiKey) localStorage.setItem(LS_KEY, state.apiKey);
      else localStorage.removeItem(LS_KEY);
      localStorage.setItem(LS_MODEL, state.model);
      updateKeyIndicator();
      closeModal("settingsModal");
    });

    document.getElementById("btnClearKey").addEventListener("click", () => {
      state.apiKey = "";
      document.getElementById("apiKeyInput").value = "";
      localStorage.removeItem(LS_KEY);
      updateKeyIndicator();
      document.getElementById("keyTestResult").textContent = "Removed saved API key from this browser.";
    });

    document.getElementById("btnTestKey").addEventListener("click", async () => {
      const key = document.getElementById("apiKeyInput").value.trim();
      const out = document.getElementById("keyTestResult");
      if (!key) {
        out.textContent = "Paste an API key starting with AIza... first.";
        return;
      }
      out.textContent = "Testing key against Google AI Studio...";
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
        const genModels = (data.models || [])
          .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
          .map((m) => m.name.replace(/^models\//, ""))
          .filter((name) => name.startsWith("gemini-"));

        const sel = document.getElementById("modelSelect");
        const currentVal = sel.value;
        const existing = new Set(Array.from(sel.options).map((o) => o.value));
        genModels.forEach((mName) => {
          if (!existing.has(mName) && (mName.includes("flash") || mName.includes("pro"))) {
            const opt = document.createElement("option");
            opt.value = mName;
            opt.textContent = mName;
            sel.appendChild(opt);
          }
        });
        if (Array.from(sel.options).some((o) => o.value === currentVal)) {
          sel.value = currentVal;
        }
        out.style.color = "var(--acc)";
        out.textContent = `✓ Key works! Found ${genModels.length} available Gemini models.`;
      } catch (err) {
        out.style.color = "var(--warn)";
        out.textContent = `✗ Key test failed: ${err.message}`;
      }
    });

    // Vocab Modal & Exports
    document.getElementById("btnVocab").addEventListener("click", () => {
      renderVocabList();
      openModal("vocabModal");
    });

    document.getElementById("btnExportTSV").addEventListener("click", () => {
      if (state.vocab.length === 0) return;
      const header = "Simplified\tTraditional\tPinyin\tEnglish\tNotes\n";
      const rows = state.vocab
        .map((v) => [v.simp, v.trad, v.pinyin, v.gloss, v.note || ""].map((x) => String(x).replace(/\t|\n/g, " ")).join("\t"))
        .join("\n");
      const blob = new Blob([header + rows], { type: "text/tab-separated-values;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `chinese_vocab_${new Date().toISOString().slice(0, 10)}.tsv`;
      a.click();
    });

    document.getElementById("btnExportMD").addEventListener("click", async () => {
      if (state.vocab.length === 0) return;
      const lines = [
        "| 简体 | 繁體 (TW) | Pinyin | Meaning | Note |",
        "|---|---|---|---|---|",
        ...state.vocab.map((v) => `| ${v.simp} | ${v.trad} | ${v.pinyin} | ${v.gloss} | ${v.note || ""} |`),
      ];
      await navigator.clipboard.writeText(lines.join("\n"));
      const btn = document.getElementById("btnExportMD");
      btn.textContent = "Copied Markdown!";
      setTimeout(() => (btn.textContent = "Copy Markdown Table"), 1400);
    });

    // History Modal
    document.getElementById("btnHistory").addEventListener("click", () => {
      renderHistoryList();
      openModal("historyModal");
    });

    document.getElementById("btnClearHistory").addEventListener("click", () => {
      state.history = [];
      localStorage.removeItem(LS_HISTORY);
      renderHistoryList();
    });

    // Generic Modal Close buttons + Escape key
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll(".modal-backdrop").forEach((bd) => {
      bd.addEventListener("click", (e) => {
        if (e.target === bd) bd.classList.remove("open");
      });
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeWordPopover();
        document.querySelectorAll(".modal-backdrop.open").forEach((m) => m.classList.remove("open"));
      }
    });

    window.addEventListener("resize", () => {
      if (state.doc && state.doc.imageDataUrl && state.prefs.imgMode === "overlay") {
        renderImageOverlays();
      }
    });
  }

  // ---------- Boot ----------
  window.addEventListener("load", () => {
    if (!initOpenCC()) {
      const fallbackScript = document.createElement("script");
      fallbackScript.src = "https://unpkg.com/opencc-js@1.4.2/dist/umd/full.js";
      fallbackScript.onload = () => {
        initOpenCC();
        if (state.doc) renderDocument();
      };
      document.head.appendChild(fallbackScript);
      return;
    }
    if (state.doc) renderDocument();
  });

  bindEvents();
  updateKeyIndicator();
  updateVocabBadge();

  // Load recent history item or interactive screenshot demo out-of-the-box
  if (state.history.length > 0) {
    const h = state.history[0];
    state.doc = {
      title: h.title,
      imageDataUrl: h.imageDataUrl,
      thumbDataUrl: h.imageDataUrl,
      blocks: h.blocks,
    };
    state.activeBlockIdx = h.imageDataUrl ? 0 : null;
    renderDocument();
  } else {
    loadDemoScreenshot();
  }
})();
