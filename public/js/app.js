// ==================== STATE & CONSTANTS ====================
    const SAMPLE_SLIDES = [
      {
        id: 'sample-1',
        name: 'Phnom Penh Morning',
        src: 'assets/scene1.jpg'
      },
      {
        id: 'sample-2',
        name: 'Rainy Twilight Lamp',
        src: 'assets/scene2.jpg'
      },
      {
        id: 'sample-3',
        name: 'Sunset Railway Bridge',
        src: 'assets/scene3.jpg'
      }
    ];

    const MCP_TOOLS = [
      { name: 'text_to_speech', desc: 'Convert Khmer/English text to natural KiriTTS speech audio URL.' },
      { name: 'get_word_timestamps', desc: 'Word-level timings for tight Khmer SRT subtitle alignment.' },
      { name: 'list_voices', desc: 'List available built-in (Maly, Nita, Chanda, Bora, Arun...) and cloned voices.' },
      { name: 'transcribe_audio', desc: 'Transcribe audio URL into text, SRT, VTT, or word-timestamp JSON.' },
      { name: 'start_transcription_job', desc: 'Queue long recordings for async transcription.' },
      { name: 'get_transcription_job', desc: 'Check status and partial text of a queued transcription job.' },
      { name: 'generate_music', desc: 'Create original Khmer or English songs with vocals from prompt/lyrics.' },
      { name: 'clone_voice', desc: 'Create a custom cloned voice from a 5–30s sample clip.' },
      { name: 'get_usage', desc: 'Check remaining credits, plan tier, and renewal date before rendering.' }
    ];

    const GEMINI_SCRIPTS = [
      'math3d.py', 'dialogue_sync.py', 'srt_captions.py', 'audio_mux.py', 'render_video.py', 'helper.js'
    ];

    const STORY_TEMPLATES = [
      [
        'មនុស្សគ្រប់គ្នាគិតថា ព្រឹកព្រលឹមនៅតាមច្រកផ្លូវនេះស្ងាត់ជ្រងំ',
        'ប៉ុន្តែនៅក្រោមភ្លៀងធ្លាក់យប់មិញ មានរឿងមួយដែលគ្មានអ្នកដឹង',
        'ពន្លឺចង្កៀងលឿងមួយនេះ បានចាំអ្នកណាម្នាក់ដោយស្ងៀមស្ងាត់',
        'រហូតដល់ថ្ងៃលិចលើស្ពានរថភ្លើង ទើបយើងដឹងថា... សេចក្តីស្រឡាញ់ពិតមិនដែលបាត់បង់ទេ'
      ],
      [
        'តើអ្នកធ្លាប់គិតទេថា អ្នកដែលនិយាយរឹងរូសបំផុត ប្រហែលជាអ្នកដែលឈឺចាប់ជាងគេ?',
        'កាលពីក្មេង យើងឃើញតែសកម្មភាពខាងក្រៅរបស់គាត់',
        'ប៉ុន្តែនៅពីក្រោយភ្លៀងយប់ជ្រៅ គាត់បានលះបង់ដោយមិននិយាយមួយម៉ាត់',
        'ពេលថ្ងៃថ្មីមកដល់ យើងទើបយល់ពីតម្លៃនៃមិត្តភាពដ៏បរិសុទ្ធ'
      ],
      [
        'Every morning looked ordinary down this quiet Phnom Penh alley.',
        'Yet under the rainy street lamp, someone carried a silent promise.',
        'When the golden train crossed the bridge, the truth finally came to light.',
        'Real kindness never asks for credit—it just keeps the light on.'
      ]
    ];

    const I18N = {
      km: {
        tagline: 'ស្ទូឌីយោបង្កើត Video & AI Skill (Claude + Gemini + KiriTTS MCP)',
        wiz_title: 'ជម្រើស ១០ សំណួរ (Guided Story Setup Wizard)',
        wiz_sub: 'ជ្រើសរើសងាយៗ ដើម្បីបង្កើត Script 7-Beat (Zero Horror) ឬ Copy Prompt ទៅ Claude / Gemini',
        tab_video: 'Video Studio',
        tab_claude: 'Skill: Claude AI',
        tab_gemini: 'Skill: Gemini',
        tab_mcp: 'KiriTTS MCP',
        tab_settings: 'API & Settings',
        vid_mode_title: 'ទម្រង់វីដេអូ (Video Engine Mode)',
        mode_slideshow: 'AI Slideshow',
        mode_slideshow_desc: 'រូបភាព AI + Ken Burns + Caption + KiriTTS',
        mode_3d: '3D Cel-Shaded',
        mode_3d_desc: 'Zick Siik 3D v2.0 scene.json export',
        mode_kinetic: 'Kinetic Quote',
        mode_kinetic_desc: 'អក្សរខ្មែរមានចលនាលើផ្ទៃស្រទន់',
        slides_title: 'រូបភាពឈុតឆាក (Scenes)',
        btn_upload_img: 'បន្ថែមរូបភាព',
        script_title: 'Script & អក្សររត់ (1 ជួរ = 1 ឈុត Caption)',
        btn_sample_script: 'គំរូ 7-Beat ថ្មី',
        lbl_voice: 'សំឡេង KiriTTS',
        lbl_sec_per_slide: 'វិនាទីក្នុង 1 ឈុត:',
        lbl_audio_file: 'សំឡេង Voiceover (MP3/WAV)',
        btn_attach_audio: 'ភ្ជាប់ Audio',
        btn_copy_kiri_prompt: 'Copy Prompt ទៅ KiriTTS MCP',
        preview_title: 'Live Video Preview',
        btn_play: 'ចាក់មើល',
        btn_pause: 'ផ្អាក',
        btn_export_vid: 'Generate Video',
        claude_sub: 'ទម្រង់ XML + MCP Tool Hooks + SKILL.md',
        gemini_sub: 'ទម្រង់ YAML Frontmatter + Bundled Scripts',
        lbl_skill_name: 'ឈ្មោះ Skill',
        lbl_skill_desc: 'គោលបំណង / Description',
        lbl_skill_lang: 'ភាសាអាទិភាព',
        lbl_claude_mode: 'ទម្រង់ Claude',
        lbl_out_type: 'ប្រភេទ Output',
        lbl_skill_rules: 'ច្បាប់សំខាន់ៗ (1 ជួរ = 1 ច្បាប់)',
        lbl_skill_steps: 'ជំហាន Workflow (1 ជួរ = 1 ជំហាន)',
        mcp_desc: 'ភ្ជាប់តាម OAuth Sign-In ដោយមិនបាច់បិទភ្ជាប់ API Key — ប្រើបានគ្រប់ Plan (រួមទាំង Free)។',
        mcp_note: 'ចំណាំ៖ ការ Sign-In ទៅគណនី KiriTTS ត្រូវធ្វើក្នុង MCP Host របស់អ្នក (ដូចជា Claude, Cursor ឬ VS Code) ព្រោះទំព័រ Web Preview មិនរក្សាទុក OAuth Token ផ្ទាល់ខ្លួនរបស់អ្នកបានទេ។',
        mcp_tools_title: 'Tools ផ្លូវការរបស់ KiriTTS MCP Server',
        settings_title: 'AI API Keys (BYOK Local Vault)',
        settings_desc: 'Keys រក្សាទុកតែក្នុង Browser Storage (localStorage) របស់អ្នកប៉ុណ្ណោះ — គ្មានការបញ្ជូនទៅ Server ភាគីទីបីឡើយ។',
        skip_link: 'រំលងទៅមាតិកាចម្បង',
        btn_save_keys: 'រក្សាទុក Keys',
        btn_clear_keys: 'លុបទាំងអស់',
        roadmap_title: 'មុខងារអាចបន្ថែមពេលក្រោយ (Modular Roadmap)',
        rm_thumb: 'បង្កើតគម្រប YouTube 16:9 & Shorts ស្វ័យប្រវត្តិពីឈុតឆាក។',
        rm_seo: 'បង្កើតចំណងជើង Viral 5, Description & Tags ≤ 500 តួអក្សរ។',
        rm_music: 'ភ្ជាប់ generate_music ពី KiriTTS MCP ឬ Suno Custom Mode។'
      },
      en: {
        tagline: 'AI Video & Skill Creation Studio (Claude + Gemini + KiriTTS MCP)',
        wiz_title: '10-Question Guided Story Wizard',
        wiz_sub: 'Pick your 10 options to generate a 7-Beat zero-horror script or copy the full prompt for Claude / Gemini',
        tab_video: 'Video Studio',
        tab_claude: 'Skill: Claude AI',
        tab_gemini: 'Skill: Gemini',
        tab_mcp: 'KiriTTS MCP',
        tab_settings: 'API & Settings',
        vid_mode_title: 'Video Engine Mode',
        mode_slideshow: 'AI Slideshow',
        mode_slideshow_desc: 'AI images + Ken Burns + Captions + KiriTTS',
        mode_3d: '3D Cel-Shaded',
        mode_3d_desc: 'Zick Siik 3D v2.0 scene.json export',
        mode_kinetic: 'Kinetic Quote',
        mode_kinetic_desc: 'Animated Khmer typography over gradients',
        slides_title: 'Scene Images',
        btn_upload_img: 'Add Images',
        script_title: 'Script & Captions (1 line = 1 cue)',
        btn_sample_script: 'New 7-Beat Sample',
        lbl_voice: 'KiriTTS Voice',
        lbl_sec_per_slide: 'Seconds per scene:',
        lbl_audio_file: 'Voiceover Audio (MP3/WAV)',
        btn_attach_audio: 'Attach Audio',
        btn_copy_kiri_prompt: 'Copy KiriTTS MCP Prompt',
        preview_title: 'Live Video Preview',
        btn_play: 'Play Preview',
        btn_pause: 'Pause',
        btn_export_vid: 'Export Video (.webm)',
        claude_sub: 'XML structure + MCP Tool Hooks + SKILL.md',
        gemini_sub: 'YAML Frontmatter + Bundled Scripts',
        lbl_skill_name: 'Skill Name',
        lbl_skill_desc: 'Purpose / Description',
        lbl_skill_lang: 'Priority Language',
        lbl_claude_mode: 'Claude Format',
        lbl_out_type: 'Output Type',
        lbl_skill_rules: 'Core Rules (1 line = 1 rule)',
        lbl_skill_steps: 'Workflow Steps (1 line = 1 step)',
        mcp_desc: 'OAuth sign-in with no API key required — works on every KiriTTS plan including Free.',
        mcp_note: 'Note: KiriTTS MCP sign-in happens inside your MCP host (Claude, Cursor, or VS Code); web previews cannot store your private OAuth session directly.',
        mcp_tools_title: 'Official KiriTTS MCP Server Tools',
        settings_title: 'AI API Keys (BYOK Local Vault)',
        settings_desc: 'Keys are stored only in your browser localStorage — never sent to any third-party server.',
        skip_link: 'Skip to main content',
        btn_save_keys: 'Save Keys',
        btn_clear_keys: 'Clear All',
        roadmap_title: 'Future Expandable Modules (Roadmap)',
        rm_thumb: 'Auto-generate 16:9 YouTube & Shorts thumbnails from scenes.',
        rm_seo: 'Generate 5 viral titles, description, and tags ≤ 500 chars.',
        rm_music: 'Bridge generate_music from KiriTTS MCP or Suno Custom Mode.'
      }
    };

    const state = {
      lang: 'km',
      tab: 'video',
      vmode: 'slideshow',
      aspect: '9:16',
      slideDur: 3.5,
      templateIdx: 0,
      slides: SAMPLE_SLIDES.map(s => ({ ...s, imgEl: null })),
      playing: false,
      elapsed: 0,
      rafId: null,
      lastTs: 0,
      recording: false,
      audioUrl: null,
      audioEl: null,
      audioName: '',
      claudeTools: new Set(['text_to_speech', 'get_word_timestamps', 'list_voices', 'get_usage']),
      geminiScripts: new Set(['math3d.py', 'dialogue_sync.py', 'srt_captions.py', 'audio_mux.py', 'render_video.py', 'helper.js']),
      mcpTarget: 'claude',
      wizChar: 'Doraemon (Nobita, Gian, Suneo)',
      wizEnding: 'Open-Loop (ភ្ជាប់ត្រឡប់ទៅដើមវីដេអូវិញ)',
      wizOpen: false
    };

    // ==================== UTILITIES ====================
    function showToast(msg, type = 'info') {
      const box = document.getElementById('toast-box');
      const el = document.createElement('div');
      el.className = `toast ${type}`;
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(() => { el.remove(); }, 2800);
    }

    function copyText(text, okMsg = 'Copied!') {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast(okMsg, 'ok')).catch(() => fallbackCopy(text, okMsg));
      } else {
        fallbackCopy(text, okMsg);
      }
    }
    function fallbackCopy(text, okMsg) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); showToast(okMsg, 'ok'); } catch (_) { showToast('Copy failed', 'warn'); }
      ta.remove();
    }

    function downloadFile(filename, content, mime = 'text/plain;charset=utf-8') {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Downloaded ${filename}`, 'ok');
    }

    function escapeHtml(str) {
      return String(str).replace(/[&<>"']/g, ch => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      })[ch]);
    }

    function safeGetStorage(k, fallback = '') {
      try { return localStorage.getItem(k) || fallback; } catch (_) { return fallback; }
    }
    function safeSetStorage(k, v) {
      try { localStorage.setItem(k, v); } catch (_) {}
    }
    function safeRemoveStorage(k) {
      try { localStorage.removeItem(k); } catch (_) {}
    }

    // ==================== I18N ====================
    function applyLanguage() {
      const dict = I18N[state.lang];
      document.documentElement.lang = state.lang;
            document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        if (dict[key]) el.textContent = dict[key];
      });
      document.getElementById('lbl-play-btn').textContent = state.playing ? dict.btn_pause : dict.btn_play;
    }

    // ==================== NAVIGATION ====================
    function switchTab(tabId) {
      state.tab = tabId;
      document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabId);
        btn.setAttribute('aria-current', btn.dataset.tab === tabId ? 'page' : 'false');
      });
      document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.classList.toggle('hidden', panel.id !== `panel-${tabId}`);
      });
    }

    // ==================== SLIDES & IMAGES ====================
    function preloadSlideImage(slide) {
      if (slide.imgEl) return;
      const img = new Image();
      img.onload = () => {
        slide.imgEl = img;
        drawVideoFrame(state.elapsed);
      };
      img.src = slide.src;
    }

    function renderSlidesGrid() {
      const grid = document.getElementById('slides-grid');
      grid.innerHTML = '';
      state.slides.forEach((s, idx) => {
        preloadSlideImage(s);
        const card = document.createElement('div');
        card.className = 'slide';
        const safeName = escapeHtml(s.name);
        card.innerHTML = `
          <img src="${s.src}" alt="${safeName}">
          <div class="slide-cap">
            <span>#${idx + 1} ${safeName}</span>
          </div>
          <button type="button" data-del-slide="${s.id}" aria-label="${state.lang === 'km' ? 'លុបរូបភាពនេះ' : 'Remove this image'}" class="slide-del">
            <span aria-hidden="true">×</span>
          </button>
        `;
        grid.appendChild(card);
      });
      grid.querySelectorAll('[data-del-slide]').forEach(btn => {
        btn.addEventListener('click', () => {
          if (state.slides.length <= 1) {
            showToast(state.lang === 'km' ? 'ត្រូវរក្សាទុកយ៉ាងតិច 1 រូបភាព' : 'Keep at least 1 slide', 'warn');
            return;
          }
          state.slides = state.slides.filter(x => x.id !== btn.dataset.delSlide);
          renderSlidesGrid();
          drawVideoFrame(state.elapsed);
        });
      });
      if (window.lucide) lucide.createIcons();
    }

    // ==================== SCRIPT & SRT HELPERS ====================
    function getScriptLines() {
      const raw = document.getElementById('input-script').value || '';
      const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      return lines.length ? lines : ['BAiCBM Video Studio'];
    }

    function getTotalDuration() {
      const lines = getScriptLines();
      if (state.audioEl && isFinite(state.audioEl.duration) && state.audioEl.duration > 0.5) {
        return state.audioEl.duration;
      }
      return Math.max(3.0, lines.length * state.slideDur);
    }

    function formatSrtTime(sec) {
      const ms = Math.floor((sec % 1) * 1000);
      const s = Math.floor(sec) % 60;
      const m = Math.floor(sec / 60) % 60;
      const h = Math.floor(sec / 3600);
      const p = (n, w = 2) => String(n).padStart(w, '0');
      return `${p(h)}:${p(m)}:${p(s)},${p(ms, 3)}`;
    }

    function buildSrtContent() {
      const lines = getScriptLines();
      const total = getTotalDuration();
      const per = total / lines.length;
      return lines.map((line, i) => {
        const s = i * per;
        const e = (i + 1) * per;
        return `${i + 1}\n${formatSrtTime(s)} --> ${formatSrtTime(e)}\n${line}\n`;
      }).join('\n');
    }

    function buildSceneJson() {
      const lines = getScriptLines();
      return JSON.stringify({
        brand: 'Zick Siik 3D Studio',
        watermark: 'BAiCBM',
        aspect: state.aspect,
        kiri_voice: document.getElementById('select-voice').value,
        scenes: [
          {
            mood: 'daylight',
            fraction: 0.30,
            camera: { eye_start: [0.3, 2.0, 7.6], eye_end: [-0.2, 1.95, 7.0], target: [0.0, 0.95, -1.0] },
            props: ['alley', 'door', 'stall', 'bench', 'lamp'],
            script_note: lines[0] || ''
          },
          {
            mood: 'rain_twilight',
            fraction: 0.40,
            camera: { eye_start: [-0.45, 1.85, 7.2], eye_end: [-0.2, 1.88, 6.6], target: [0.0, 0.9, -1.2] },
            props: ['alley', 'door', 'bench', 'lamp'],
            script_note: lines[Math.floor(lines.length / 2)] || ''
          },
          {
            mood: 'golden_sunset',
            fraction: 0.30,
            camera: { eye_start: [0.4, 2.05, 7.4], eye_end: [-0.25, 2.0, 6.8], target: [0.0, 0.95, -1.0] },
            props: ['alley', 'door', 'bench', 'lamp', 'bridge'],
            script_note: lines[lines.length - 1] || ''
          }
        ]
      }, null, 2);
    }

    // ==================== LIVE CANVAS RENDERER ====================
    function wrapCanvasLines(ctx, text, maxW) {
      const words = text.split(/\s+/);
      const lines = [];
      let cur = '';
      words.forEach(w => {
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width <= maxW) {
          cur = test;
        } else {
          if (cur) lines.push(cur);
          if (ctx.measureText(w).width > maxW) {
            let chunk = '';
            for (const ch of w) {
              if (ctx.measureText(chunk + ch).width <= maxW) chunk += ch;
              else { lines.push(chunk); chunk = ch; }
            }
            cur = chunk;
          } else {
            cur = w;
          }
        }
      });
      if (cur) lines.push(cur);
      return lines;
    }

    function drawCoverImage(ctx, img, w, h, zoom, panX) {
      const iw = img.naturalWidth || img.width || w;
      const ih = img.naturalHeight || img.height || h;
      const scale = Math.max(w / iw, h / ih) * zoom;
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (w - dw) * 0.5 + panX;
      const dy = (h - dh) * 0.5;
      ctx.drawImage(img, dx, dy, dw, dh);
    }

    function drawTornPaperCaption(ctx, text, w, h, isVert) {
      const fontSize = Math.round(w * (isVert ? 0.044 : 0.030));
      ctx.font = `700 ${fontSize}px "Noto Sans Khmer", "Inter", sans-serif`;
      const maxTW = w * (isVert ? 0.80 : 0.72);
      const lines = wrapCanvasLines(ctx, text, maxTW);
      const lh = fontSize * 1.48;
      const padX = Math.round(w * 0.048);
      const padY = Math.round(fontSize * 0.45);
      const maxMeasured = Math.max(...lines.map(l => ctx.measureText(l).width), 120);
      const bw = Math.min(w - 36, maxMeasured + padX * 2);
      const bh = lines.length * lh + padY * 2;
      const x = (w - bw) / 2;
      const yCenter = h * (isVert ? 0.79 : 0.855);
      const y = yCenter - bh / 2;

      // Shadow
      ctx.fillStyle = 'rgba(10, 12, 20, 0.55)';
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 6, bw, bh, 8);
      ctx.fill();

      // Cream card
      ctx.fillStyle = '#fcf5e4';
      ctx.strokeStyle = '#16161c';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(x, y, bw, bh, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#14161c';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((ln, i) => {
        ctx.fillText(ln, w / 2, y + padY + lh * i + lh / 2);
      });
    }

    function drawVideoFrame(t) {
      const canvas = document.getElementById('video-canvas');
      const isVert = state.aspect === '9:16';
      const w = isVert ? 540 : 960;
      const h = isVert ? 960 : 540;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      const lines = getScriptLines();
      const total = getTotalDuration();
      const wrappedT = total > 0 ? (t % total) : 0;
      const cueIdx = Math.min(lines.length - 1, Math.floor((wrappedT / total) * lines.length));
      const cueDur = total / lines.length;
      const localP = ((wrappedT % cueDur) / Math.max(0.01, cueDur));

      if (state.vmode === 'slideshow' && state.slides.length > 0) {
        const sIdx = cueIdx % state.slides.length;
        const slide = state.slides[sIdx];
        if (slide && slide.imgEl) {
          const zoom = 1.03 + localP * 0.11;
          const panX = (sIdx % 2 === 0 ? -1 : 1) * (localP - 0.5) * 28;
          drawCoverImage(ctx, slide.imgEl, w, h, zoom, panX);
        } else {
          const g = ctx.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, '#1e1b4b');
          g.addColorStop(1, '#0f172a');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
      } else if (state.vmode === 'cel3d') {
        const sceneMood = cueIdx % 3;
        const g = ctx.createLinearGradient(0, 0, 0, h);
        if (sceneMood === 0) { g.addColorStop(0, '#6caee8'); g.addColorStop(1, '#ebf0f6'); }
        else if (sceneMood === 1) { g.addColorStop(0, '#1a243e'); g.addColorStop(1, '#425276'); }
        else { g.addColorStop(0, '#403470'); g.addColorStop(1, '#faa866'); }
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // Simple ground & cel-shaded character silhouettes
        ctx.fillStyle = sceneMood === 1 ? '#343a4a' : '#8d867e';
        ctx.fillRect(0, h * 0.58, w, h * 0.42);
        // Cute stylized 3D-like avatars
        const bob = Math.sin(t * 3.2) * 5;
        [[w * 0.36, '#3a80d4', '#f2cba8'], [w * 0.64, '#e6e8ec', '#e8c4a0']].forEach(([cx, shirt, skin], idx) => {
          const cy = h * 0.56 + (idx === 0 ? bob : -bob * 0.5);
          ctx.fillStyle = 'rgba(15,18,28,0.35)';
          ctx.beginPath(); ctx.ellipse(cx, h * 0.64, w * 0.08, w * 0.025, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = shirt; ctx.strokeStyle = '#121218'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.roundRect(cx - w * 0.06, cy - h * 0.08, w * 0.12, h * 0.14, 24); ctx.fill(); ctx.stroke();
          ctx.fillStyle = skin;
          ctx.beginPath(); ctx.arc(cx, cy - h * 0.12, w * 0.065, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#121218';
          ctx.beginPath(); ctx.arc(cx - w * 0.022, cy - h * 0.125, 4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(cx + w * 0.022, cy - h * 0.125, 4, 0, Math.PI * 2); ctx.fill();
        });
        ctx.fillStyle = 'rgba(15,23,42,0.6)';
        ctx.fillRect(14, 14, 175, 28);
        ctx.fillStyle = '#7dd3fc';
        ctx.font = 'bold 13px Inter, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`Zick Siik 3D • Mood ${sceneMood + 1}`, 22, 32);
      } else {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#0f172a');
        g.addColorStop(0.5, '#2e1065');
        g.addColorStop(1, '#083344');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(124, 58, 237, 0.22)';
        ctx.beginPath();
        ctx.arc(w * (0.3 + Math.sin(t * 0.7) * 0.15), h * 0.36, w * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft bottom vignette for readability
      const vig = ctx.createLinearGradient(0, h * 0.62, 0, h);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(0,0,0,0.52)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, h * 0.62, w, h * 0.38);

      // Subtle watermark
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '700 14px Inter, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('BAiCBM', w - 18, 30);

      // Caption card
      drawTornPaperCaption(ctx, lines[cueIdx], w, h, isVert);

      const meta = document.getElementById('lbl-preview-meta');
      meta.textContent = `${isVert ? '1080×1920' : '1920×1080'} • ${wrappedT.toFixed(1)}s / ${total.toFixed(1)}s`;
    }

    function tickPlayback(ts) {
      if (!state.playing) return;
      if (!state.lastTs) state.lastTs = ts;
      const dt = (ts - state.lastTs) / 1000;
      state.lastTs = ts;
      state.elapsed += dt;
      drawVideoFrame(state.elapsed);
      state.rafId = requestAnimationFrame(tickPlayback);
    }

    function togglePlay() {
      if (!state.playing) dropStaleVoice();
      state.playing = !state.playing;
      const dict = I18N[state.lang];
      document.getElementById('lbl-play-btn').textContent = state.playing ? dict.btn_pause : dict.btn_play;
      if (state.playing) {
        state.lastTs = 0;
        if (state.audioEl) {
          state.audioEl.currentTime = state.elapsed % Math.max(0.1, state.audioEl.duration || 1);
          state.audioEl.play().catch(() => {});
        }
        state.rafId = requestAnimationFrame(tickPlayback);
      } else {
        if (state.rafId) cancelAnimationFrame(state.rafId);
        if (state.audioEl) state.audioEl.pause();
      }
    }

    // ---------- KiriTTS voiceover ----------
    const voiceKey = () => `${document.getElementById('select-voice').value}|${getScriptLines().join('\n')}`;

    function setAudio(blob, name, key) {
      if (state.audioEl) state.audioEl.pause();
      if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
      state.audioBlob = blob;
      state.voiceKey = key;
      state.audioName = name;
      state.audioUrl = blob ? URL.createObjectURL(blob) : null;
      state.audioEl = blob ? new Audio(state.audioUrl) : null;
      document.getElementById('lbl-audio-name').textContent = name || 'ភ្ជាប់ Audio';
      if (!state.audioEl) return drawVideoFrame(0);
      state.audioEl.addEventListener('loadedmetadata', () => {
        state.elapsed = 0;
        drawVideoFrame(0);
        showToast(`សំឡេងរួចរាល់ (${state.audioEl.duration.toFixed(1)}s)`, 'ok');
      });
    }

    // A generated voice no longer matches once the script or voice changes.
    function dropStaleVoice() {
      if (!state.voiceKey || state.voiceKey === voiceKey()) return false;
      setAudio(null, '', null);
      showToast('Script ឬសំឡេងបានប្តូរ សូមបង្កើតសំឡេងម្តងទៀត', 'warn');
      return true;
    }

    async function generateVoice() {
      const btn = document.getElementById('btn-kiri-voice');
      const input = getScriptLines().join('\n');
      if (!document.getElementById('input-script').value.trim()) return showToast('សូមសរសេរ Script ជាមុន', 'warn');
      if (input.length > 4096) return showToast('Script វែងពេក (អតិបរមា 4096 តួ)', 'warn');
      const key = voiceKey();
      btn.disabled = true;
      btn.textContent = 'កំពុងបង្កើតសំឡេង...';
      try {
        const r = await fetch('/api/tts/kiri', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ input, voice: document.getElementById('select-voice').value })
        });
        if (r.status === 401) return location.replace('/login');
        if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'បង្កើតសំឡេងមិនបាន');
        setAudio(await r.blob(), 'KiriTTS voice', key);
      } catch (e) {
        showToast(e.message, 'warn');
      } finally {
        btn.disabled = false;
        btn.textContent = 'បង្កើតសំឡេង KiriTTS';
        if (window.loadUsage) window.loadUsage();
      }
    }

    async function exportWebmVideo() {
      if (state.recording) return;
      const canvas = document.getElementById('video-canvas');
      if (!canvas.captureStream || typeof MediaRecorder === 'undefined') {
        showToast(state.lang === 'km' ? 'Browser នេះមិនគាំទ្រ MediaRecorder ទេ' : 'MediaRecorder not supported in this browser', 'warn');
        return;
      }
      if (dropStaleVoice()) return;
      state.recording = true;
      state.playing = false;
      if (state.rafId) cancelAnimationFrame(state.rafId);
      if (state.audioEl) state.audioEl.pause();
      document.getElementById('lbl-play-btn').textContent = I18N[state.lang].btn_play;

      let audioCtx = null, source = null, audioDest = null, buffer = null;
      if (state.audioUrl) {
        try {
          audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          const resumed = audioCtx.resume();
          const data = await (await fetch(state.audioUrl)).arrayBuffer();
          buffer = await audioCtx.decodeAudioData(data);
          await resumed;
          audioDest = audioCtx.createMediaStreamDestination();
          source = audioCtx.createBufferSource();
          source.buffer = buffer;
          source.connect(audioDest);
        } catch (_) {
          if (audioCtx) audioCtx.close();
          state.recording = false;
          return showToast('អានឯកសារសំឡេងមិនបាន', 'warn');
        }
      }
      const total = buffer ? Math.min(180, buffer.duration) : Math.min(25, getTotalDuration());
      const wrap = document.getElementById('rec-progress-wrap');
      const bar = document.getElementById('rec-progress-bar');
      const status = document.getElementById('rec-status-txt');
      wrap.classList.remove('hidden');

      const stream = canvas.captureStream(30);
      if (audioDest) audioDest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      const chunks = [];
      let mr;
      const mime = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
        .find(t => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t));
      mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      mr.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      mr.onstop = () => {
        const type = mr.mimeType || mime || 'video/webm';
        const ext = type.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunks, { type });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `BAiCBM_${state.vmode}_${state.aspect.replace(':', 'x')}.${ext}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        state.recording = false;
        if (audioCtx) audioCtx.close();
        wrap.classList.add('hidden');
        bar.style.width = '0%';
        showToast(state.lang === 'km' ? `បង្កើត Video (.${ext}) ជោគជ័យ!` : `Video (.${ext}) generated!`, 'ok');
      };

      const start = performance.now();
      mr.start();
      if (source) source.start();
      function step(now) {
        const el = (now - start) / 1000;
        const pct = Math.min(100, (el / total) * 100);
        bar.style.width = `${pct}%`;
        status.textContent = `Rendering ${el.toFixed(1)}s / ${total.toFixed(1)}s (${Math.round(pct)}%)`;
        drawVideoFrame(el);
        if (el < total) {
          requestAnimationFrame(step);
        } else {
          mr.stop();
        }
      }
      requestAnimationFrame(step);
    }

    // ==================== SKILL GENERATORS ====================
    function renderToggleChips(containerId, items, activeSet, colorClass, onChange) {
      const box = document.getElementById(containerId);
      box.innerHTML = '';
      items.forEach(item => {
        const active = activeSet.has(item);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.type = 'button';
        btn.className = active ? 'chip is-active' : 'chip';
        btn.setAttribute('aria-pressed', active);
        btn.textContent = item;
        btn.addEventListener('click', () => {
          if (activeSet.has(item)) activeSet.delete(item);
          else activeSet.add(item);
          renderToggleChips(containerId, items, activeSet, colorClass, onChange);
          onChange();
        });
        box.appendChild(btn);
      });
    }

    function updateClaudeSkill() {
      const name = document.getElementById('c-name').value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || 'custom-claude-skill';
      const desc = document.getElementById('c-desc').value.trim();
      const lang = document.getElementById('c-lang').value;
      const fmt = document.getElementById('c-format').value;
      const rules = document.getElementById('c-rules').value.split(/\r?\n/).map(r => r.trim()).filter(Boolean);
      const tools = [...state.claudeTools];

      const md = `---
name: ${name}
description: ${desc}
target: ${fmt}
mcp_server: https://mcp.kiritts.com/mcp
---

<role>
You are the BAiCBM assistant executing the **${name}** workflow.
Primary language: **${lang}**.
</role>

<mcp_connector>
Server URL: https://mcp.kiritts.com/mcp
Auth: OAuth sign-in (works on all plans including Free)
Enabled tools:
${tools.map(t => `- ${t}`).join('\n') || '- (none selected)'}
</mcp_connector>

<rules>
${rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}
</rules>

<output_contract>
1. Confirm language (${lang}) before drafting.
2. Check KiriTTS credit usage with \`get_usage\` when audio is requested.
3. Produce clean copy-paste Khmer/English script, SRT cues, and matching scene metadata.
</output_contract>`;

      document.getElementById('c-output').textContent = md;
      const badge = document.getElementById('c-validator');
      const ok = name.length >= 3 && desc.length >= 15 && rules.length >= 1;
      badge.textContent = ok ? 'Valid ✓' : 'Needs details';
      badge.className = ok ? 'badge ok' : 'badge warn';
    }

    function updateGeminiSkill() {
      const name = document.getElementById('g-name').value.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-') || 'custom-gemini-skill';
      const desc = document.getElementById('g-desc').value.trim();
      const lang = document.getElementById('g-lang').value;
      const outType = document.getElementById('g-output-type').value;
      const steps = document.getElementById('g-steps').value.split(/\r?\n/).map(r => r.trim()).filter(Boolean);
      const scripts = [...state.geminiScripts];

      const md = `---
name: ${name}
description: ${desc}
file_names:
${scripts.map(s => `  - scripts/${s}`).join('\n') || '  - SKILL.md'}
  - SKILL.md
---
# ${name}

Priority Language: **${lang}** | Default Output: **${outType}**
Voice MCP Integration: \`https://mcp.kiritts.com/mcp\` (KiriTTS OAuth MCP)

## Mandatory Workflow

${steps.map((s, i) => `### Step ${i + 1}\n${s}`).join('\n\n')}

## Quality Gates
- Zero horror or copyrighted recycled scripts.
- Verify Khmer Unicode shaping (\`Noto Sans Khmer Bold\` + \`raqm\`) with zero clipping.
- Keep YouTube Shorts captions inside safe zone (\`y = 0.79\`).
- Preview contact sheet before rendering final output.

## Bundled Scripts
${scripts.map(s => `- \`scripts/${s}\``).join('\n') || '- None'}`;

      document.getElementById('g-output').textContent = md;
      const badge = document.getElementById('g-validator');
      const ok = name.length >= 3 && desc.length >= 15 && steps.length >= 2;
      badge.textContent = ok ? 'Valid ✓' : 'Add ≥2 steps';
      badge.className = ok ? 'badge ok' : 'badge warn';
    }

    // ==================== MCP HUB ====================
    function renderMcpConfig() {
      let json = '';
      if (state.mcpTarget === 'claude') {
        json = `// Claude Desktop / claude.ai → Settings → Connectors → Add Custom Connector
{
  "name": "KiriTTS",
  "url": "https://mcp.kiritts.com/mcp",
  "authentication": "Always required (OAuth sign-in)"
}`;
      } else if (state.mcpTarget === 'cursor') {
        json = `{
  "mcpServers": {
    "kiritts": {
      "url": "https://mcp.kiritts.com/mcp"
    }
  }
}`;
      } else {
        json = `{
  "server": "kiritts-mcp",
  "transport": "streamable-http",
  "endpoint": "https://mcp.kiritts.com/mcp",
  "auth": "oauth2",
  "note": "Sign in once with your KiriTTS account in your MCP host."
}`;
      }
      document.getElementById('mcp-config-output').textContent = json;
      document.querySelectorAll('.mcp-target-btn').forEach(btn => {
        const active = btn.dataset.mcptarget === state.mcpTarget;
        btn.classList.toggle('is-active', active);
      });
    }

    function renderMcpToolsDirectory() {
      const grid = document.getElementById('mcp-tools-grid');
      grid.innerHTML = MCP_TOOLS.map(t => `
        <div class="tile">
          <code>${t.name}</code>
          <p class="hint">${t.desc}</p>
        </div>
      `).join('');
    }

    // ==================== SETTINGS VAULT ====================
    function refreshKeyBadges() {
      const cKey = safeGetStorage('baicbm_claude_key');
      const gKey = safeGetStorage('baicbm_gemini_key');
      document.getElementById('key-claude').value = cKey;
      document.getElementById('key-gemini').value = gKey;
      document.getElementById('model-claude').value = safeGetStorage('baicbm_claude_model', 'claude-sonnet-4-20250514');
      document.getElementById('model-gemini').value = safeGetStorage('baicbm_gemini_model', 'gemini-2.5-flash');

      const bc = document.getElementById('badge-claude-key');
      bc.textContent = cKey ? 'បានរក្សាទុក' : 'មិនទាន់មាន';
      bc.className = cKey ? 'badge ok' : 'badge';

      const bg = document.getElementById('badge-gemini-key');
      bg.textContent = gKey ? 'បានរក្សាទុក' : 'មិនទាន់មាន';
      bg.className = gKey ? 'badge ok' : 'badge';
    }


    // ==================== 10-QUESTION GUIDED WIZARD ====================
    const WIZ_CHARS = [
      'Doraemon (Nobita, Gian, Suneo)',
      'Tom & Jerry (Tom, Jerry, Spike)',
      'Shinchan (Shiro, Hiroshi, Misae)',
      'Oggy & Cockroaches',
      'Powerpuff Girls (Mojo Jojo, Prof.)',
      'Ben 10 (Grandpa Max, Gwen)'
    ];
    const WIZ_ENDINGS = [
      'Open-Loop (ភ្ជាប់ត្រឡប់ទៅដើមវីដេអូវិញ)',
      'មេរៀនជីវិតខ្លីៗ (Quote ចាក់ដោត)',
      'សំណួរឱ្យអ្នកមើល Comment'
    ];

    function renderWizChips() {
      const q1 = document.getElementById('wiz-q1');
      if (q1) {
        q1.innerHTML = '';
        WIZ_CHARS.forEach(ch => {
          const active = state.wizChar === ch && !document.getElementById('wiz-q1-custom').value.trim();
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = active ? 'chip is-active' : 'chip';
          btn.setAttribute('aria-pressed', active);
          btn.textContent = ch;
          btn.addEventListener('click', () => {
            state.wizChar = ch;
            document.getElementById('wiz-q1-custom').value = '';
            renderWizChips();
          });
          q1.appendChild(btn);
        });
      }
      const q10 = document.getElementById('wiz-q10');
      if (q10) {
        q10.innerHTML = '';
        WIZ_ENDINGS.forEach(ed => {
          const active = state.wizEnding === ed;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = active ? 'chip is-active' : 'chip';
          btn.setAttribute('aria-pressed', active);
          btn.textContent = ed;
          btn.addEventListener('click', () => {
            state.wizEnding = ed;
            renderWizChips();
          });
          q10.appendChild(btn);
        });
      }
    }

    function getWizChoices() {
      const custom = document.getElementById('wiz-q1-custom').value.trim();
      return {
        character: custom || state.wizChar,
        genre: document.getElementById('wiz-q2').value,
        format: document.getElementById('wiz-q3').value,
        theme: document.getElementById('wiz-q4').value,
        audience: document.getElementById('wiz-q5').value,
        tone: document.getElementById('wiz-q6').value,
        pov: document.getElementById('wiz-q7').value,
        castCount: document.getElementById('wiz-q8').value,
        moods: document.getElementById('wiz-q9').value,
        ending: state.wizEnding
      };
    }

    function buildFull10QPrompt() {
      const c = getWizChoices();
      return `អ្នកជាអ្នកសរសេរស្គ្រីបវីដេអូ 3D / Slideshow សម្រាប់ BAiCBM & Zick Siik 3D Studio។

ជម្រើសទាំង ១០ ដែលខ្ញុំបានជ្រើសរើស៖
1. តុក្កតា ឬតួអង្គ: ${c.character}
2. ប្រភេទសាច់រឿង (Genre): ${c.genre}
3. ទម្រង់ និងរយៈពេល: ${c.format}
4. អារម្មណ៍ស្នូល (Core Theme): ${c.theme}
5. ក្រុមអ្នកមើលគោលដៅ: ${c.audience}
6. ស្ទីលភាសា និងទឹកដមសំឡេង: ${c.tone}
7. ទស្សនៈអ្នកនិទាន (POV): ${c.pov}
8. ចំនួនតួអង្គសំខាន់: ${c.castCount}
9. បរិយាកាសឈុត 3 ដំណាក់កាល: ${c.moods}
10. របៀបបញ្ចប់វីដេអូ: ${c.ending}

សូមសរសេរស្គ្រីបដើម 100% ជាភាសាខ្មែរធម្មជាតិ តាមរចនាសម្ព័ន្ធ 7-Beat នេះ៖
- Counter-Intuitive Hook (0-5s)
- Surface Myth (5-15s)
- Emotional Pivot Question (15-18s)
- Hidden Burden / Backstory (18-39s)
- Heroic Proof / Climax (39-49s)
- Universal Human Truth (49-55s)
- Ending (55-57s) តាមជម្រើសលេខ 10

លក្ខខណ្ឌដាច់ខាត៖
- Zero Horror (ហាមឈុតខ្មោច ឈាម ឬរន្ធត់)
- ហាមដាក់ emoji, [SFX], ឈ្មោះអ្នកនិយាយ (Narrator:) និងលេខ 1-7 ក្នុងអត្ថបទ
- plain text សុទ្ធ ចែកជាកថាខណ្ឌខ្លីៗ សម្រាប់ Copy ទៅបញ្ចូល KiriTTS MCP បានភ្លាមៗ

នៅខាងក្រោមស្គ្រីប សូមបន្ថែម 3 បន្ទាត់សម្រាប់ឈុត 3D (តួអង្គទី 1, តួអង្គទី 2, អារម្មណ៍ឈុត 3 ដំណាក់កាល)។`;
    }

    function generateDraftFrom10Q() {
      const c = getWizChoices();
      const shortName = c.character.split('(')[0].trim();
      const openLine = c.pov.includes('និយាយផ្ទាល់')
        ? `អ្នកធ្លាប់ឆ្ងល់ទេថា ហេតុអ្វី ${shortName} តែងតែធ្វើដូចជាមិនខ្វល់?`
        : c.pov.includes('First-person')
          ? `ខ្ញុំមិនដែលប្រាប់អ្នកណាទេថា ខ្ញុំលាក់រឿងនេះយូរប៉ុណ្ណា។`
          : `មនុស្សគ្រប់គ្នាគិតថា រឿងរបស់ ${shortName} គឺធម្មតាបំផុត។`;
      const endLine = c.ending.includes('Comment')
        ? `ចុះអ្នកវិញ ធ្លាប់មានមនុស្សបែបនេះនៅក្បែរខ្លួនទេ?`
        : c.ending.includes('Quote')
          ? `សេចក្តីល្អពិតប្រាកដ មិនត្រូវការការទះដៃឡើយ។`
          : `ហើយនោះហើយជាមូលហេតុដែល ${shortName} នៅតែជ្រើសរើសភាពស្ងៀមស្ងាត់។`;
      const lines = [
        openLine,
        `កាលពីដំបូង គ្រប់គ្នាមើលឃើញតែផ្ទៃខាងក្រៅនៃ ${shortName}`,
        `ប៉ុន្តែនៅពីក្រោយ ${c.moods.split('->')[1]?.trim() || 'យប់ភ្លៀងធ្លាក់'} មានការពិតមួយ`,
        `គឺ${c.theme} ដែលមិនដែលមានអ្នកដឹង`,
        `ទង្វើតូចមួយនៅវិនាទីចុងក្រោយ បានបង្ហាញពីទឹកចិត្តពិត`,
        endLine
      ];
      document.getElementById('input-script').value = lines.join('\n');
      state.elapsed = 0;
      drawVideoFrame(0);
      showToast(state.lang === 'km' ? 'បានបង្កើតស្គ្រីប 7-Beat តាមជម្រើសទាំង ១០!' : 'Generated 7-Beat draft from your 10 choices!', 'ok');
    }

    // ==================== INIT ====================
    function init() {
      document.getElementById('input-script').value = STORY_TEMPLATES[0].join('\n');

      // Nav tabs
      document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
      });

      // Video mode cards
      document.querySelectorAll('.vmode-card').forEach(card => {
        card.addEventListener('click', () => {
          state.vmode = card.dataset.vmode;
          document.querySelectorAll('.vmode-card').forEach(c => {
            const active = c.dataset.vmode === state.vmode;
            c.classList.toggle('is-active', active);
          });
          document.getElementById('slides-box').classList.toggle('hidden', state.vmode !== 'slideshow');
          drawVideoFrame(state.elapsed);
        });
      });

      // Aspect ratio
      document.querySelectorAll('.aspect-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.aspect = btn.dataset.aspect;
          document.querySelectorAll('.aspect-btn').forEach(b => {
            const active = b.dataset.aspect === state.aspect;
            b.classList.toggle('is-active', active);
          });
          drawVideoFrame(state.elapsed);
        });
      });

      // Upload slide images
      document.getElementById('input-slide-upload').addEventListener('change', e => {
        const files = [...(e.target.files || [])];
        files.forEach(file => {
          const reader = new FileReader();
          reader.onload = ev => {
            state.slides.push({
              id: `up-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name: file.name.replace(/\.[^.]+$/, '').slice(0, 18),
              src: ev.target.result,
              imgEl: null
            });
            renderSlidesGrid();
            drawVideoFrame(state.elapsed);
          };
          reader.readAsDataURL(file);
        });
        e.target.value = '';
      });

      // Upload audio
      document.getElementById('input-audio-upload').addEventListener('change', e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        setAudio(file, file.name, null);
      });
      document.getElementById('btn-kiri-voice').addEventListener('click', generateVoice);

      // Script & duration
      document.getElementById('input-script').addEventListener('input', () => drawVideoFrame(state.elapsed));
      document.getElementById('input-slide-dur').addEventListener('input', e => {
        state.slideDur = parseFloat(e.target.value);
        document.getElementById('lbl-dur-val').textContent = `${state.slideDur.toFixed(1)}s`;
        drawVideoFrame(state.elapsed);
      });

      document.getElementById('btn-gen-template').addEventListener('click', () => {
        state.templateIdx = (state.templateIdx + 1) % STORY_TEMPLATES.length;
        document.getElementById('input-script').value = STORY_TEMPLATES[state.templateIdx].join('\n');
        state.elapsed = 0;
        drawVideoFrame(0);
        showToast(state.lang === 'km' ? 'បានប្តូរគំរូ Script ថ្មី!' : 'Loaded new script template!', 'ok');
      });

      document.getElementById('btn-copy-mcp-tts').addEventListener('click', () => {
        const voice = document.getElementById('select-voice').value;
        const script = document.getElementById('input-script').value.trim();
        const prompt = `Using KiriTTS MCP (text_to_speech + get_word_timestamps), read this script in voice "${voice}":\n\n${script}`;
        copyText(prompt, state.lang === 'km' ? 'បាន Copy Prompt ទៅ KiriTTS MCP!' : 'Copied KiriTTS MCP prompt!');
      });

      document.getElementById('btn-dl-srt').addEventListener('click', () => {
        downloadFile('baicbm_captions.srt', buildSrtContent(), 'text/plain;charset=utf-8');
      });

      document.getElementById('btn-dl-scene-json').addEventListener('click', () => {
        downloadFile('baicbm_scene.json', buildSceneJson(), 'application/json;charset=utf-8');
      });

      document.getElementById('btn-play-toggle').addEventListener('click', togglePlay);
      document.getElementById('btn-record-export').addEventListener('click', exportWebmVideo);


      // Skill Marketplace: publish listings and buy with the authenticated Wallet.
      async function loadMarketplace(platform) {
        const target=document.getElementById('market-list-'+platform);
        if(!target) return;
        target.innerHTML='<div class="card hint">កំពុងទាញយក Skill...</div>';
        try {
          const response=await fetch('/api/marketplace/skills?platform='+encodeURIComponent(platform),{headers:{Accept:'application/json'}});
          const data=await response.json();
          if(!response.ok||!data.ok) throw new Error(data.error||'មិនអាចទាញយក Skill បានទេ។');
          if(!data.items.length){target.innerHTML='<div class="card hint" style="grid-column:1/-1">មិនទាន់មាន Skill ដាក់លក់ទេ។ អ្នកអាចដាក់ Skill ដំបូងនៅផ្នែកខាងឆ្វេង។</div>';return;}
          target.innerHTML=data.items.map(item=>{
            const price=item.currency==='USD'?'$'+(Number(item.price_minor)/100).toFixed(2):Number(item.price_minor).toLocaleString()+'៛';
            const cover=item.image_url
              ?'<img class="market-cover" src="'+escapeHtml(item.image_url)+'" alt="'+escapeHtml(item.title)+'" loading="lazy">'
              :'<div class="market-cover" role="img" aria-label="Skill cover" style="display:grid;place-items:center;color:white;font-size:25px;font-weight:800">'+(platform==='claude'?'C':'G')+'</div>';
            const action=item.is_owner||item.purchased
              ?'<button class="btn btn-primary" type="button" data-market-content="'+item.id+'">'+(item.is_owner?'មើល Skill របស់ខ្ញុំ':'បើក Skill ដែលបានទិញ')+'</button>'
              :'<button class="btn btn-primary" type="button" data-market-buy="'+item.id+'">ទិញ Skill · '+price+'</button>';
            return '<article class="market-card">'+cover+'<div class="market-body"><div class="market-title">'+escapeHtml(item.title)+'</div><p class="market-desc">'+escapeHtml(item.description||'គ្មានការពិពណ៌នា')+'</p><div class="market-meta">ដោយ '+escapeHtml(item.seller_name||'BAiCBM Seller')+'</div><div class="market-price">'+price+'</div>'+action+'<pre class="market-content hidden" id="market-content-'+item.id+'"></pre></div></article>';
          }).join('');
        } catch(error) {
          target.innerHTML='<div class="card hint" style="grid-column:1/-1">'+escapeHtml(error.message)+'</div>';
        }
      }
      ['claude','gemini'].forEach(platform=>{
        const form=document.getElementById('market-form-'+platform);
        if(form) form.addEventListener('submit',async event=>{
          event.preventDefault();
          const button=form.querySelector('button[type="submit"]');
          const status=document.getElementById('market-status-'+platform);
          const fd=new FormData(form);
          const price=Number(fd.get('price'));
          const currency=String(fd.get('currency'));
          const priceMinor=Math.round(price*(currency==='USD'?100:1));
          button.disabled=true; status.textContent='កំពុងដាក់លក់...';
          try {
            const response=await fetch('/api/marketplace/skills',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({platform,title:fd.get('title'),description:fd.get('description'),image_url:fd.get('image_url'),price_minor:priceMinor,currency,content:fd.get('content')})});
            const data=await response.json();
            if(!response.ok||!data.ok) throw new Error(data.error||'មិនអាចដាក់លក់បានទេ។');
            form.reset(); status.textContent='បានដាក់លក់ Skill ជោគជ័យ!'; showToast('បានបន្ថែម Skill ទៅ Marketplace','ok'); await loadMarketplace(platform);
          } catch(error) {status.textContent=error.message;showToast(error.message,'warn');}
          finally {button.disabled=false;}
        });
        const refresh=document.querySelector('[data-market-refresh="'+platform+'"]');
        if(refresh) refresh.addEventListener('click',()=>loadMarketplace(platform));
      });
      document.addEventListener('click',async event=>{
        const buy=event.target.closest('[data-market-buy]');
        if(buy){
          const id=buy.dataset.marketBuy;
          if(!confirm('បញ្ជាក់ការទិញ Skill នេះ? ប្រាក់នឹងត្រូវកាត់ពី Wallet របស់អ្នក។')) return;
          buy.disabled=true;
          try{
            const response=await fetch('/api/marketplace/skills/'+id+'/purchase',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
            const data=await response.json();
            if(!response.ok||!data.ok) throw new Error(data.error||'ការទិញបរាជ័យ។');
            showToast(data.already_purchased?'អ្នកបានទិញ Skill នេះរួចហើយ។':'ទិញ Skill ជោគជ័យ!','ok');
            const panel=buy.closest('.tab-panel'); const platform=panel?.id.replace('panel-skill-',''); if(platform) await loadMarketplace(platform);
          }catch(error){showToast(error.message,'warn');buy.disabled=false;}
        }
        const view=event.target.closest('[data-market-content]');
        if(view){
          const id=view.dataset.marketContent, box=document.getElementById('market-content-'+id);
          if(!box) return;
          if(!box.dataset.loaded){
            view.disabled=true;
            try{
              const response=await fetch('/api/marketplace/skills/'+id+'/content');
              const data=await response.json();
              if(!response.ok||!data.ok) throw new Error(data.error||'មិនអាចបើក Skill បានទេ។');
              box.textContent=data.item.content; box.dataset.loaded='1';
            }catch(error){box.textContent=error.message;}
            finally{view.disabled=false;}
          }
          box.classList.toggle('hidden');
        }
      });
      loadMarketplace('claude');
      loadMarketplace('gemini');

      // MCP Hub
      document.getElementById('btn-copy-mcp-url').addEventListener('click', () => copyText('https://mcp.kiritts.com/mcp', 'MCP URL copied!'));
      document.getElementById('btn-copy-mcp-cfg').addEventListener('click', () => copyText(document.getElementById('mcp-config-output').textContent, 'MCP config copied!'));
      document.querySelectorAll('.mcp-target-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.mcpTarget = btn.dataset.mcptarget;
          renderMcpConfig();
        });
      });

      // Settings
      document.getElementById('btn-save-keys').addEventListener('click', () => {
        safeSetStorage('baicbm_claude_key', document.getElementById('key-claude').value.trim());
        safeSetStorage('baicbm_gemini_key', document.getElementById('key-gemini').value.trim());
        safeSetStorage('baicbm_claude_model', document.getElementById('model-claude').value);
        safeSetStorage('baicbm_gemini_model', document.getElementById('model-gemini').value);
        refreshKeyBadges();
        showToast(state.lang === 'km' ? 'បានរក្សាទុក API Keys ក្នុង Browser!' : 'API keys saved locally!', 'ok');
      });
      document.getElementById('btn-clear-keys').addEventListener('click', () => {
        ['baicbm_claude_key', 'baicbm_gemini_key', 'baicbm_claude_model', 'baicbm_gemini_model'].forEach(safeRemoveStorage);
        refreshKeyBadges();
        showToast(state.lang === 'km' ? 'បានលុប Keys ទាំងអស់' : 'All saved keys cleared', 'info');
      });

      // 10-Question Wizard wiring
      renderWizChips();
      document.getElementById('wiz-q1-custom').addEventListener('input', renderWizChips);
      document.getElementById('wiz-q3').addEventListener('change', e => {
        const opt = e.target.selectedOptions[0];
        const asp = opt && opt.dataset.aspect;
        if (asp && asp !== state.aspect) {
          state.aspect = asp;
          document.querySelectorAll('.aspect-btn').forEach(b => {
            const active = b.dataset.aspect === state.aspect;
            b.classList.toggle('is-active', active);
          });
          drawVideoFrame(state.elapsed);
        }
      });
      document.getElementById('btn-toggle-wiz').addEventListener('click', () => {
        state.wizOpen = !state.wizOpen;
        document.getElementById('wiz-body').classList.toggle('hidden', !state.wizOpen);
      });
      document.getElementById('btn-wiz-apply').addEventListener('click', generateDraftFrom10Q);
      document.getElementById('btn-wiz-copy-prompt').addEventListener('click', () => {
        copyText(buildFull10QPrompt(), state.lang === 'km' ? 'បាន Copy Prompt ១០ សំណួរ!' : 'Copied 10-Question Prompt!');
      });
      document.getElementById('btn-wiz-sync-skills').addEventListener('click', () => {
        const c = getWizChoices();
        const ruleSummary = [
          `Character focus: ${c.character}`,
          `Genre: ${c.genre} | Theme: ${c.theme} (Zero Horror)`,
          `Format: ${c.format} | Cast: ${c.castCount}`,
          `Tone: ${c.tone} | POV: ${c.pov}`,
          `3-Stage Moods: ${c.moods}`,
          `Ending: ${c.ending}`
        ].join('\n');
        document.getElementById('c-rules').value = ruleSummary;
        document.getElementById('g-steps').value = ruleSummary;
        updateClaudeSkill();
        updateGeminiSkill();
        showToast(state.lang === 'km' ? 'បានបញ្ជូនជម្រើសទៅ Claude & Gemini Skill Tabs!' : 'Synced choices to Claude & Gemini Skill tabs!', 'ok');
      });

      applyLanguage();
      renderSlidesGrid();
      updateClaudeSkill();
      updateGeminiSkill();
      renderMcpConfig();
      renderMcpToolsDirectory();
      refreshKeyBadges();
      drawVideoFrame(0);
      if (window.lucide) lucide.createIcons();
    }

    window.addEventListener('load', init);

(function(){
      async function checkHealth(){
        const bar = document.getElementById('cloud-sync-bar');
        const dot = document.getElementById('cloud-dot');
        const lbl = document.getElementById('cloud-lbl');
        try {
          const r = await fetch('/api/health');
          if (!r.ok) return;
          const d = await r.json();
          if (bar) bar.classList.remove('hidden');
          if (d.db === 'connected') {
            dot.className = 'dot ok';
            lbl.textContent = 'PostgreSQL Connected';
          } else {
            dot.className = 'dot warn';
            lbl.textContent = 'Server Online (No DB)';
          }
        } catch (_) {}
      }
      window.addEventListener('load', function(){
        checkHealth();
        const sp = document.getElementById('btn-cloud-save-proj');
        if (sp) sp.addEventListener('click', async function(){
          const scriptEl = document.getElementById('input-script');
          const voiceEl = document.getElementById('select-voice');
          const payload = {
            title: (scriptEl?.value || 'BAiCBM Project').split('\n')[0].slice(0, 60),
            voice: voiceEl?.value || 'Maly',
            script_text: scriptEl?.value || ''
          };
          const r = await fetch('/api/projects', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
          });
          const d = await r.json();
          if (typeof showToast === 'function') {
            showToast(d.ok ? 'Saved project to PostgreSQL!' : (d.error || 'Save failed'), d.ok ? 'ok' : 'warn');
          }
        });
        const ss = document.getElementById('btn-cloud-save-skill');
        if (ss) ss.addEventListener('click', async function(){
          const isGemini = !document.getElementById('panel-skill-gemini')?.classList.contains('hidden');
          const payload = {
            platform: isGemini ? 'gemini' : 'claude',
            name: document.getElementById(isGemini ? 'g-name' : 'c-name')?.value || 'skill',
            description: document.getElementById(isGemini ? 'g-desc' : 'c-desc')?.value || '',
            content: document.getElementById(isGemini ? 'g-output' : 'c-output')?.textContent || ''
          };
          const r = await fetch('/api/skills', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
          });
          const d = await r.json();
          if (typeof showToast === 'function') {
            showToast(d.ok ? ('Saved ' + payload.platform + ' skill to PostgreSQL!') : (d.error || 'Save failed'), d.ok ? 'ok' : 'warn');
          }
        });
      });
    })();
