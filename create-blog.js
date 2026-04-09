/**
 * ╔═══════════════════════════════════════════════════════════════╗
 * ║          KICKS MACHINE — AUTOMATED BLOG WORKFLOW             ║
 * ║                                                               ║
 * ║  Creates one fully-researched, SEO-friendly blog per run.    ║
 * ║  Output: blogs/YYYY-MM-DD-[slug].md  +  blogs/images/        ║
 * ║                                                               ║
 * ║  Usage:                                                       ║
 * ║    node create-blog.js                  ← Claude picks topic  ║
 * ║    node create-blog.js "adidas samba"   ← manual topic        ║
 * ╚═══════════════════════════════════════════════════════════════╝
 */

import Anthropic from '@anthropic-ai/sdk';
import axios from 'axios';
import * as cheerio from 'cheerio';
import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';
import dotenv from 'dotenv';
dotenv.config();

// ─── Guards ───────────────────────────────────────────────────────────────────
if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY === 'your_api_key_here') {
  console.error(chalk.red('\n  ✗  ANTHROPIC_API_KEY missing in .env\n'));
  process.exit(1);
}

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

// ═══════════════════════════════════════════════════════════════════════════════
//  BRAND KNOWLEDGE BASE  (scraped from kicksmachine.com — April 2026)
// ═══════════════════════════════════════════════════════════════════════════════
const BRAND = {
  name: 'Kicks Machine',
  domain: 'kicksmachine.com',
  tagline: 'The Love your Sneaker Deserves',
  description: 'India\'s go-to destination for sneakers, luxury bags, streetwear, and lifestyle accessories.',
  audience: 'Indians aged 15–50, both men and women, with luxury taste and street-culture sensibility.',
  voice: 'Casual but polished — like a knowledgeable friend who\'s deep into sneaker culture. Warm, never preachy. India-first.',

  // ── Blog-worthy collections (for topic ideas + internal links) ──────────────
  collections: [
    // Nike
    { name: 'Nike', slug: 'nike' },
    { name: 'Nike Dunks', slug: 'nike-dunks' },
    { name: 'Nike SB Dunk', slug: 'nike-sb-dunk' },
    { name: 'Nike Dunk High', slug: 'nike-dunk-high' },
    { name: 'Nike Dunk Low', slug: 'nike-dunk-low' },
    { name: 'Nike Air Force 1', slug: 'nike-air-force-1' },
    { name: 'Nike Running', slug: 'nike-running' },
    { name: 'Nike V2K', slug: 'nike-v2k' },
    { name: 'Nike Travis Scott', slug: 'travis-scott-sneakers' },
    // Jordan
    { name: 'Air Jordan 1', slug: 'air-jordan-1' },
    { name: 'Air Jordan 1 High', slug: 'air-jordan-1-high' },
    { name: 'Air Jordan 1 Low', slug: 'air-jordan-1-low' },
    { name: 'Air Jordan 1 Mid', slug: 'air-jordan-1-mid' },
    { name: 'Air Jordan 3', slug: 'air-jordan-3' },
    { name: 'Air Jordan 4', slug: 'air-jordan-4' },
    { name: 'All Air Jordans', slug: 'all-nike-air-jordan' },
    // Adidas
    { name: 'Adidas', slug: 'adidas' },
    { name: 'Adidas Samba', slug: 'adidas-samba' },
    { name: 'Adidas Gazelle', slug: 'adidas-gazelle' },
    { name: 'Adidas Spezial', slug: 'adidas-spezial' },
    { name: 'Adidas Adifom', slug: 'adidas-adifom' },
    { name: 'Adidas SL 72', slug: 'adidas-sl-72' },
    { name: 'Adidas Exclusives', slug: 'adidas-exclusives' },
    // Yeezy
    { name: 'Yeezy Sneakers', slug: 'yeezy-sneakers' },
    { name: 'Yeezy Slide', slug: 'yeezy-slide' },
    { name: 'Yeezy Foam Runners', slug: 'yeezy-foam-runners' },
    // Running / Performance
    { name: 'New Balance', slug: 'new-balance' },
    { name: 'On Running', slug: 'on-running' },
    { name: 'Hoka', slug: 'hoka' },
    { name: 'ASICS', slug: 'asics-1' },
    { name: 'Salomon', slug: 'salomon' },
    { name: 'Saucony', slug: 'saucony' },
    { name: 'Brooks', slug: 'brooks' },
    // Luxury Sneakers
    { name: 'Balenciaga', slug: 'balenciaga' },
    { name: 'Dior', slug: 'dior' },
    { name: 'Gucci', slug: 'gucci' },
    { name: 'Louis Vuitton', slug: 'louis-vuitton' },
    { name: 'Off-White', slug: 'off-white' },
    { name: 'Alexander McQueen', slug: 'alexander-mcqueen' },
    { name: 'Maison Mihara Yasuhiro', slug: 'maison-mihara-yasuhiro' },
    { name: 'Golden Goose', slug: 'golden-gooze' },
    // Other Sneakers
    { name: 'Converse', slug: 'converse' },
    { name: 'Onitsuka Tiger', slug: 'onitsuka-tiger' },
    { name: 'Dr. Martens', slug: 'dr-martens' },
    // Bags
    { name: 'All Bags', slug: 'all-bags' },
    { name: 'Luxury Bags', slug: 'luxury' },
    { name: 'Coach Bags', slug: 'coach-bags' },
    { name: 'Michael Kors Bags', slug: 'micheal-kors-bags' },
    { name: 'Louis Vuitton Bags', slug: 'louis-vuitton-bags' },
    { name: 'Balenciaga Bags', slug: 'balenciaga-bags' },
    { name: 'Prada Bags', slug: 'prada-bags' },
    { name: 'Marc Jacobs Bags', slug: 'marc-jacobs-bags' },
    { name: 'Jacquemus', slug: 'jacquemus' },
    { name: 'Loewe Bags', slug: 'loewe-bags' },
    { name: 'Tory Burch Bags', slug: 'tory-burch-bags' },
    { name: 'Kate Spade Bags', slug: 'kate-spade-bags' },
    { name: 'Telfar Bags', slug: 'telfar-bags' },
    // Streetwear
    { name: 'Streetwear', slug: 'hype-clothing' },
    { name: 'Supreme', slug: 'supreme' },
    { name: 'Essentials Fear of God', slug: 'essentials' },
    { name: 'Travis Scott', slug: 'travis-scott' },
    { name: 'Trapstar', slug: 'trapstar' },
    { name: 'Palm Angels', slug: 'palm-angels' },
    { name: 'Hellstar', slug: 'hellstar' },
    { name: 'Stussy', slug: 'stussy' },
    { name: 'CDG Play', slug: 'cdg-play' },
    { name: 'BAPE', slug: 'bape' },
    // Lifestyle & Fitness
    { name: 'Gymshark', slug: 'gym-shark' },
    { name: 'SKIMS', slug: 'skims' },
    { name: 'Lululemon', slug: 'lulumelon' },
    { name: 'Alo Yoga', slug: 'alo-yoga' },
    // Beauty
    { name: 'Beauty', slug: 'beauty' },
    { name: 'Rhode', slug: 'rhode' },
    { name: 'Glossier', slug: 'glossier' },
    // Accessories
    { name: 'Sunglasses', slug: 'sunglasses' },
    { name: 'Watches', slug: 'watches' },
    { name: 'Stanley Cups', slug: 'all-stanley' },
    // Sneaker Care
    { name: 'Sneaker Care', slug: 'sneaker-care' },
    { name: 'Sneaker Laces', slug: 'all-laces' },
    // Deals
    { name: 'Sneaker Steals', slug: 'sneaker-steals' },
    { name: 'Grails', slug: 'grails' },
    { name: 'All Sneakers', slug: 'all-sneakers' },
  ],

  // ── Known product prices (for accurate references in blog) ──────────────────
  sampleProducts: [
    { name: 'Air Jordan 1 SP Travis Scott Medium Olive', price: '₹49,799–₹68,999', slug: 'air-jordan-1' },
    { name: 'Jordan 4 Retro Black Cat', price: '₹29,999', slug: 'air-jordan-4' },
    { name: 'Jordan 4 Retro Zen Master', price: '₹26,999', slug: 'air-jordan-4' },
    { name: 'Adidas IND CR Samba', price: '₹7,499', slug: 'adidas-samba' },
    { name: 'Adidas Samba OG Clear Orange Semi Coral', price: '₹7,999–₹8,499', slug: 'adidas-samba' },
    { name: 'Adidas Yeezy Slide Salt', price: '₹17,999', slug: 'yeezy-slide' },
    { name: 'Nike Court Borough Low 2 GS', price: '₹2,999', slug: 'nike' },
    { name: 'Nike Gamma Force', price: '₹3,799–₹3,999', slug: 'nike' },
    { name: 'Nike Dunk Low Graffiti Pink', price: 'Available on site', slug: 'nike-dunks' },
    { name: 'Air Jordan 1 Retro Low OG Mystic Navy', price: 'Available on site', slug: 'air-jordan-1-low' },
  ],
};

// Helper to build a KM collection URL
const kmUrl = (slug) => `https://www.kicksmachine.com/collections/${slug}`;

// ═══════════════════════════════════════════════════════════════════════════════
//  PHASE 1 — TOPIC SELECTION
//  If user passes a topic, use it. Otherwise Claude picks a trending one.
// ═══════════════════════════════════════════════════════════════════════════════
async function pickTopic(manualTopic) {
  if (manualTopic) {
    console.log(chalk.green(`  ✓  Topic from argument: "${manualTopic}"`));
    return manualTopic;
  }

  console.log(chalk.blue('  ↳  Asking Claude to pick a trending topic...\n'));

  const collectionNames = BRAND.collections
    .map((c) => c.name)
    .join(', ');

  const prompt = `You are the content strategist for Kicks Machine (kicksmachine.com), India's top destination for sneakers, luxury bags, and streetwear.

Today is ${new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}.

Our collections include: ${collectionNames}

Pick ONE specific, trending blog topic for today. It should:
- Be timely and buzzing right now in India's sneaker/streetwear/luxury market
- Be specific enough for a 1200–1800 word blog (not too broad)
- Have real search demand from Indians aged 15–50
- Connect naturally to at least one of our collections
- NOT be a list of "top 10 sneakers" type generic content — pick something with an angle

Return ONLY a short topic phrase (5–10 words max). No explanation. Just the topic.
Examples of good output:
Adidas Samba — why India can't stop wearing it
Nike Dunk Low: the sneaker that defined a generation
Coach bags are having their biggest moment in India
Why everyone's switching to On Running shoes in 2025`;

  const response = await client.messages.create({
    model: 'claude-opus-4-6',
    max_tokens: 100,
    thinking: { type: 'adaptive' },
    messages: [{ role: 'user', content: prompt }],
  });

  const topic = response.content.find((b) => b.type === 'text')?.text?.trim() || 'Best sneakers in India 2025';
  console.log(chalk.green(`  ✓  Topic selected: "${topic}"`));
  return topic;
}

// ═══════════════════════════════════════════════════════════════════════════════
//  PHASE 2 — GOOGLE RESEARCH  (SERP scraping for real buzz + keywords)
// ═══════════════════════════════════════════════════════════════════════════════
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-IN,en;q=0.9,hi;q=0.8',
  DNT: '1',
};

async function scrapeGoogle(query) {
  const url = `https://www.google.co.in/search?q=${encodeURIComponent(query)}&hl=en&gl=in&num=10`;
  try {
    const { data } = await axios.get(url, { headers: HEADERS, timeout: 15000 });
    const $ = cheerio.load(data);

    const titles = [];
    $('h3').each((_, el) => {
      const t = $(el).text().trim();
      if (t.length > 10) titles.push(t);
    });

    const urls = [];
    $('a[href]').each((_, el) => {
      const href = $(el).attr('href') || '';
      if (href.startsWith('/url?q=')) {
        try {
          const raw = decodeURIComponent(href.slice(7).split('&')[0]);
          if (raw.startsWith('http') && !raw.includes('google.') && !urls.includes(raw)) urls.push(raw);
        } catch { /* skip */ }
      }
    });

    const paa = [];
    $('[data-q]').each((_, el) => {
      const q = $(el).attr('data-q');
      if (q && q.includes('?') && !paa.includes(q)) paa.push(q);
    });
    // fallback PAA selectors
    ['.related-question-pair', '.Q73enb'].forEach((sel) => {
      $(sel).each((_, el) => {
        const q = $(el).find('span').first().text().trim();
        if (q && q.includes('?') && q.length > 8 && !paa.includes(q)) paa.push(q);
      });
    });

    const related = [];
    ['.Q71vJc', '.s75CSd', '.fP1Qef a', '[data-term]'].forEach((sel) => {
      $(sel).each((_, el) => {
        const t = $(el).text().trim();
        if (t.length > 5 && t.length < 80 && !related.includes(t)) related.push(t);
      });
    });

    return {
      query,
      titles: titles.slice(0, 8),
      urls: urls.slice(0, 8),
      paa: paa.slice(0, 6),
      related: related.slice(0, 8),
    };
  } catch (err) {
    console.log(chalk.yellow(`  ⚠  Google blocked for "${query}" [${err.response?.status || err.code}]`));
    return { query, titles: [], urls: [], paa: [], related: [] };
  }
}

async function researchTopic(topic) {
  const queries = [
    `${topic} india 2025`,
    `${topic} buy india price`,
    `${topic} trending india`,
    `${topic} review india`,
  ];

  const results = [];
  for (let i = 0; i < queries.length; i++) {
    process.stdout.write(chalk.blue(`  [${i + 1}/${queries.length}] Searching: "${queries[i]}"...`));
    const r = await scrapeGoogle(queries[i]);
    results.push(r);
    console.log(chalk.dim(` ${r.titles.length} titles, ${r.paa.length} PAA`));
    if (i < queries.length - 1) await delay(2200);
  }
  return results;
}

// ═══════════════════════════════════════════════════════════════════════════════
//  PHASE 3 — BLOG GENERATION  (Claude Opus 4.6, streaming, adaptive thinking)
// ═══════════════════════════════════════════════════════════════════════════════
function buildCollectionsRef() {
  return BRAND.collections
    .slice(0, 40) // top 40 most relevant for the prompt
    .map((c) => `• ${c.name} → ${kmUrl(c.slug)}`)
    .join('\n');
}

function buildProductsRef() {
  return BRAND.sampleProducts
    .map((p) => `• ${p.name} — ${p.price} (${kmUrl(p.slug)})`)
    .join('\n');
}

async function generateBlog(topic, serpData) {
  const serpSummary = serpData
    .map(
      (r) =>
        `QUERY: ${r.query}\nTITLES: ${r.titles.slice(0, 5).join(' | ') || 'N/A'}\nPAA: ${r.paa.join(' | ') || 'N/A'}\nRELATED: ${r.related.slice(0, 5).join(' | ') || 'N/A'}\nURLs: ${r.urls.slice(0, 4).join(' | ') || 'N/A'}`,
    )
    .join('\n\n---\n\n');

  const systemPrompt = `You are the lead content writer for Kicks Machine (kicksmachine.com) — India's most trusted destination for sneakers, luxury bags, streetwear, and lifestyle gear.

Brand tagline: "${BRAND.tagline}"
Audience: ${BRAND.audience}
Voice: ${BRAND.voice}

WRITING STYLE RULES — follow these strictly:
1. Sound like a well-informed friend, not a press release. Conversational, warm, India-aware.
2. Casual tone — but not slangy. Think Highsnobiety meets GQ India. Occasional "honestly", "let's be real", "if you haven't already" is fine. No "yo" or excessive slang.
3. Short paragraphs (2–4 sentences). Use line breaks liberally — this is a web blog.
4. Mention Indian context naturally: refer to Indian cities (Mumbai, Delhi, Bangalore, Hyderabad), Indian occasions (Diwali gifting, college campus looks, office flex), INR prices where known.
5. Include REAL facts and stats — always cite the source in parentheses e.g. (Source: Statista, 2024) or (via Business of Fashion). Never make up stats.
6. Hyperlink KM pages NATURALLY — only where it genuinely adds value, like mentioning a product or collection. Don't force it. Max 5–6 internal links per blog.
7. [IMAGE: detailed description] — insert exactly 2 or 3 of these tags at natural points (start of hero, mid-blog, near end). Make descriptions specific enough to search for a real photo.
8. One FAQ section (5 questions) near the end — great for SEO featured snippets.
9. Strong conclusion with one natural CTA to the most relevant KM collection.
10. Word count: 1,200–1,600 words (excluding front matter).`;

  const userPrompt = `Write a complete SEO blog post for Kicks Machine on this topic: "${topic}"

GOOGLE SERP RESEARCH (use this to understand current buzz and extract keywords):
${serpSummary}

KICKS MACHINE COLLECTIONS (use these for internal links — only link naturally):
${buildCollectionsRef()}

REAL KM PRODUCT PRICES (use when mentioning specific products):
${buildProductsRef()}

OUTPUT FORMAT — return exactly this structure, nothing else before or after:

---
TITLE: [SEO title, 55–65 chars, includes primary keyword]
SLUG: [url-friendly, hyphens, no special chars]
META_DESCRIPTION: [under 155 chars, includes keyword + soft CTA mentioning Kicks Machine]
PRIMARY_KEYWORD: [main keyword phrase]
SECONDARY_KEYWORDS: [comma-separated, 4–5 keywords]
TAGS: [3–5 comma-separated tags]
READ_TIME: [estimated read time e.g. "5 min read"]
---

[Full blog content in clean Markdown below the front matter]

Rules for the blog content:
- Start with a compelling 2–3 sentence hook that earns the reader's attention
- Use ## for H2 sections, ### for H3
- Place [IMAGE: description] tags — first one right after the intro paragraph, others within sections
- Natural hyperlinks: [anchor text](https://www.kicksmachine.com/collections/slug) — integrated into sentences, never on their own line
- Cite every fact or stat: (Source: Publication Name, Year)
- FAQ section heading: ## Frequently Asked Questions
- End with a strong but natural conclusion + CTA
- Do NOT include "INTERNAL_LINKS:" or "EXTERNAL_LINKS:" sections — just weave them naturally
- Do NOT invent product names or prices not listed above`;

  console.log(chalk.cyan('\n  ✍  Claude Opus 4.6 writing your blog (streaming)...\n'));
  console.log(chalk.dim('─'.repeat(60)));

  const stream = client.messages.stream({
    model: 'claude-opus-4-6',
    max_tokens: 8000,
    thinking: { type: 'adaptive' },
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });

  let fullText = '';
  stream.on('text', (t) => {
    fullText += t;
    process.stdout.write(chalk.dim(t));
  });

  await stream.finalMessage();
  console.log('\n' + chalk.dim('─'.repeat(60)));
  return fullText;
}

// ═══════════════════════════════════════════════════════════════════════════════
//  PHASE 4 — IMAGE SOURCING
//  Finds 2–3 [IMAGE: description] tags in the blog, sources real Unsplash photos
//  (if UNSPLASH_ACCESS_KEY is set) or creates credited placeholder links.
// ═══════════════════════════════════════════════════════════════════════════════
async function sourceImages(blogText, slug) {
  const imageRegex = /\[IMAGE:\s*([^\]]+)\]/gi;
  const found = [];
  let m;
  while ((m = imageRegex.exec(blogText)) !== null) {
    found.push({ placeholder: m[0], description: m[1].trim() });
    if (found.length >= 3) break; // max 3 images per blog
  }

  if (found.length === 0) return { images: [], resolved: blogText };

  console.log(chalk.blue(`\n  🖼  Sourcing ${found.length} image(s)...`));

  const hasUnsplash = process.env.UNSPLASH_ACCESS_KEY && process.env.UNSPLASH_ACCESS_KEY !== 'your_unsplash_key_here';
  const images = [];
  let resolvedText = blogText;

  await fs.mkdir(path.join('blogs', 'images'), { recursive: true });

  for (let i = 0; i < found.length; i++) {
    const { placeholder, description } = found[i];
    const isHero = i === 0;
    const imageSlug = `${slug}-${isHero ? 'hero' : `img-0${i}`}`;

    let imageResult = null;

    if (hasUnsplash) {
      try {
        // Search Unsplash for a relevant photo
        const searchQuery = description
          .replace(/kicks machine/gi, '')
          .replace(/[^\w\s]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 100);

        const { data } = await axios.get('https://api.unsplash.com/search/photos', {
          params: { query: searchQuery, per_page: 1, orientation: isHero ? 'landscape' : 'squarish' },
          headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}` },
          timeout: 10000,
        });

        if (data.results && data.results.length > 0) {
          const photo = data.results[0];
          const photoUrl = photo.urls.regular; // 1080px wide
          const photographer = photo.user.name;
          const photographerUrl = `${photo.user.links.html}?utm_source=kicks_machine_blog&utm_medium=referral`;
          const unsplashUrl = `https://unsplash.com/?utm_source=kicks_machine_blog&utm_medium=referral`;
          const fileName = `${imageSlug}.jpg`;
          const localPath = path.join('blogs', 'images', fileName);

          // Download the image
          process.stdout.write(chalk.blue(`  ↓ Downloading: ${fileName}...`));
          const imgRes = await axios.get(photoUrl, { responseType: 'arraybuffer', timeout: 30000 });
          await fs.writeFile(localPath, Buffer.from(imgRes.data));
          console.log(chalk.green(' ✓'));

          imageResult = {
            localPath: `images/${fileName}`,
            alt: description.slice(0, 120),
            credit: `Photo by [${photographer}](${photographerUrl}) on [Unsplash](${unsplashUrl})`,
            isDownloaded: true,
          };
        }
        await delay(500); // Unsplash rate limit
      } catch (err) {
        console.log(chalk.yellow(`  ⚠  Unsplash fetch failed: ${err.message}`));
      }
    }

    // Fallback: Unsplash search URL (no download required, direct link)
    if (!imageResult) {
      const searchTerms = description
        .replace(/[^\w\s]/g, ' ')
        .replace(/\s+/g, '+')
        .trim()
        .slice(0, 80);

      const unsplashSearchUrl = `https://unsplash.com/s/photos/${encodeURIComponent(searchTerms.replace(/\+/g, ' '))}`;
      imageResult = {
        localPath: null,
        searchUrl: unsplashSearchUrl,
        alt: description.slice(0, 120),
        credit: `Image: [Search Unsplash for "${description.slice(0, 60)}"](${unsplashSearchUrl}) — Add photo + credit before publishing`,
        isDownloaded: false,
      };
      console.log(chalk.yellow(`  ⚡  Image ${i + 1}: Unsplash search URL added (manual step needed)`));
    }

    images.push({ ...imageResult, placeholder, description });

    // Replace the [IMAGE: ...] placeholder in blog text
    const imgSrc = imageResult.isDownloaded ? imageResult.localPath : imageResult.searchUrl;
    const imgMarkdown = `![${imageResult.alt}](${imgSrc})\n*${imageResult.credit}*`;
    resolvedText = resolvedText.replace(placeholder, imgMarkdown);
  }

  return { images, resolved: resolvedText };
}

// ═══════════════════════════════════════════════════════════════════════════════
//  PHASE 5 — PARSE FRONT MATTER + SAVE .MD FILE
// ═══════════════════════════════════════════════════════════════════════════════
function parseFrontMatter(text) {
  const get = (key) => {
    const match = text.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    return match ? match[1].trim() : '';
  };

  const title = get('TITLE');
  const rawSlug = get('SLUG')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const metaDescription = get('META_DESCRIPTION');
  const primaryKeyword = get('PRIMARY_KEYWORD');
  const secondaryKeywords = get('SECONDARY_KEYWORDS');
  const tags = get('TAGS');
  const readTime = get('READ_TIME');

  // Word count (approximate)
  const bodyText = text
    .replace(/^---[\s\S]+?---/m, '')
    .replace(/#{1,6}\s/g, '')
    .replace(/\[.*?\]\(.*?\)/g, '')
    .replace(/[*_`#>]/g, '');
  const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 1).length;

  // Count [IMAGE: ...] replacements (images already resolved at this point)
  const imageCount = (text.match(/!\[/g) || []).length;

  // Count internal links to KM
  const internalLinks = (text.match(/kicksmachine\.com/g) || []).length;

  return {
    title,
    slug: rawSlug || 'kicks-machine-blog',
    metaDescription,
    primaryKeyword,
    secondaryKeywords,
    tags,
    readTime,
    wordCount,
    imageCount,
    internalLinks,
  };
}

function stripFrontMatterKeys(text) {
  // Remove the raw key: value lines from the blog body, keep the --- delimiters
  return text
    .replace(/^TITLE:.*\n/m, '')
    .replace(/^SLUG:.*\n/m, '')
    .replace(/^META_DESCRIPTION:.*\n/m, '')
    .replace(/^PRIMARY_KEYWORD:.*\n/m, '')
    .replace(/^SECONDARY_KEYWORDS:.*\n/m, '')
    .replace(/^TAGS:.*\n/m, '')
    .replace(/^READ_TIME:.*\n/m, '');
}

async function saveBlog(rawBlogText, resolvedText, meta, topic, serpData) {
  await fs.mkdir('blogs', { recursive: true });

  const today = new Date().toISOString().split('T')[0];
  const fileName = `${today}-${meta.slug}.md`;
  const filePath = path.join('blogs', fileName);

  // Build PAA questions for reference
  const allPaa = serpData.flatMap((r) => r.paa).slice(0, 5);
  const allRelated = serpData.flatMap((r) => r.related).slice(0, 8);

  const blogBody = stripFrontMatterKeys(resolvedText)
    .replace(/^---\n([\s\S]*?)---\n/m, '') // remove the front matter block from body
    .trim();

  const finalMd = `---
title: "${meta.title}"
slug: "${meta.slug}"
date: "${today}"
topic: "${topic}"
primaryKeyword: "${meta.primaryKeyword}"
secondaryKeywords: "${meta.secondaryKeywords}"
metaDescription: "${meta.metaDescription}"
tags: [${meta.tags.split(',').map((t) => `"${t.trim()}"`).join(', ')}]
readTime: "${meta.readTime}"
wordCount: ${meta.wordCount}
imageCount: ${meta.imageCount}
internalLinks: ${meta.internalLinks}
status: "draft"
publishTo: "https://www.kicksmachine.com/blogs/news"
---

<!-- ══════════════════════════════════════════════════
  SEO CHECKLIST (verify before publishing)
  ✅ Primary keyword in title: ${meta.title.toLowerCase().includes(meta.primaryKeyword?.toLowerCase() || 'x') ? 'YES' : 'CHECK'}
  ✅ Meta description under 155 chars: ${(meta.metaDescription?.length || 0) <= 155 ? 'YES' : 'TRIM (' + meta.metaDescription?.length + ' chars)'}
  ✅ Word count: ${meta.wordCount} words
  ✅ Images: ${meta.imageCount}
  ✅ Internal KM links: ${meta.internalLinks}
  📌 PAA captured: ${allPaa.slice(0, 3).join(' | ')}
  📌 Related searches: ${allRelated.slice(0, 4).join(' | ')}
══════════════════════════════════════════════════ -->

${blogBody}
`;

  await fs.writeFile(filePath, finalMd, 'utf-8');
  return filePath;
}

// ═══════════════════════════════════════════════════════════════════════════════
//  MAIN RUNNER
// ═══════════════════════════════════════════════════════════════════════════════
async function main() {
  const runStart = Date.now();
  const manualTopic = process.argv[2]?.trim();

  console.log('\n' + chalk.bold.cyan('═'.repeat(58)));
  console.log(chalk.bold.cyan('  🚀  KICKS MACHINE BLOG WORKFLOW'));
  console.log(chalk.bold.cyan('═'.repeat(58)));
  console.log(chalk.white(`  Model  : Claude Opus 4.6 + Adaptive Thinking`));
  console.log(chalk.white(`  Images : ${process.env.UNSPLASH_ACCESS_KEY && process.env.UNSPLASH_ACCESS_KEY !== 'your_unsplash_key_here' ? 'Unsplash API (auto-download)' : 'Unsplash search links (manual step)'}`));
  console.log(chalk.white(`  Output : blogs/YYYY-MM-DD-[slug].md`));
  console.log(chalk.cyan('─'.repeat(58)) + '\n');

  // ── Phase 1: Topic ──────────────────────────────────────────────────────────
  console.log(chalk.bold.white('  Phase 1 — Topic Selection\n'));
  const topic = await pickTopic(manualTopic);

  // ── Phase 2: Research ───────────────────────────────────────────────────────
  console.log(chalk.bold.white('\n  Phase 2 — Google Research\n'));
  const serpData = await researchTopic(topic);

  // ── Phase 3: Write blog ─────────────────────────────────────────────────────
  console.log(chalk.bold.white('\n  Phase 3 — Blog Generation'));
  const rawBlog = await generateBlog(topic, serpData);

  // ── Phase 4: Source images ──────────────────────────────────────────────────
  console.log(chalk.bold.white('\n  Phase 4 — Image Sourcing'));
  const { images, resolved: blogWithImages } = await sourceImages(rawBlog, 'km-blog');

  // ── Phase 5: Save ───────────────────────────────────────────────────────────
  console.log(chalk.bold.white('\n  Phase 5 — Saving Blog\n'));
  const meta = parseFrontMatter(rawBlog);

  // Re-resolve with correct slug in image filenames if downloaded
  let finalBlogText = blogWithImages;
  if (images.some((img) => img.isDownloaded)) {
    // Rename downloaded images to use correct slug
    for (const img of images) {
      if (img.isDownloaded) {
        const oldName = img.localPath; // e.g. images/km-blog-hero.jpg
        const newName = oldName.replace('km-blog', meta.slug);
        try {
          await fs.rename(path.join('blogs', oldName), path.join('blogs', newName));
          finalBlogText = finalBlogText.replace(oldName, newName);
        } catch { /* already correct name or doesn't exist */ }
      }
    }
  }

  const savedPath = await saveBlog(rawBlog, finalBlogText, meta, topic, serpData);
  const elapsed = ((Date.now() - runStart) / 1000).toFixed(0);

  // ── Summary ─────────────────────────────────────────────────────────────────
  console.log('\n' + chalk.bold.cyan('═'.repeat(58)));
  console.log(chalk.bold.green('  ✅  BLOG READY!'));
  console.log(chalk.bold.cyan('═'.repeat(58)));
  console.log(chalk.white(`  Topic       : ${chalk.bold(topic)}`));
  console.log(chalk.white(`  Title       : ${chalk.bold(meta.title || 'See file')}`));
  console.log(chalk.white(`  Slug        : ${meta.slug}`));
  console.log(chalk.white(`  Keyword     : ${meta.primaryKeyword}`));
  console.log(chalk.white(`  Words       : ~${meta.wordCount}`));
  console.log(chalk.white(`  Images      : ${meta.imageCount} (${images.filter((i) => i.isDownloaded).length} downloaded, ${images.filter((i) => !i.isDownloaded).length} needs manual sourcing)`));
  console.log(chalk.white(`  KM Links    : ${meta.internalLinks} internal links`));
  console.log(chalk.white(`  Time        : ${elapsed}s`));
  console.log(chalk.cyan('─'.repeat(58)));
  console.log(chalk.white(`  📄  Saved → ${chalk.bold(savedPath)}`));
  if (images.some((img) => img.isDownloaded)) {
    console.log(chalk.white(`  🖼  Images → ${chalk.bold('blogs/images/')}`));
  }
  console.log(chalk.cyan('═'.repeat(58)) + '\n');

  // ── Publishing checklist ────────────────────────────────────────────────────
  console.log(chalk.white('  Before publishing:'));
  if (images.some((img) => !img.isDownloaded)) {
    console.log(chalk.yellow('  ⚠  Replace Unsplash search links with actual photos + photo credit'));
  }
  console.log(chalk.dim('  1. Open ' + savedPath));
  console.log(chalk.dim('  2. Review content + verify all stats are cited'));
  console.log(chalk.dim('  3. Check all KM links resolve correctly'));
  console.log(chalk.dim('  4. Copy content → Kicksmachine Shopify blog editor'));
  console.log(chalk.dim('  5. Add meta title + description from front matter'));
  console.log(chalk.dim(`  6. Set URL handle: ${meta.slug}\n`));
}

main().catch((err) => {
  console.error(chalk.red('\n  ✗  Error:'), err.message);
  if (process.env.DEBUG) console.error(err.stack);
  process.exit(1);
});
