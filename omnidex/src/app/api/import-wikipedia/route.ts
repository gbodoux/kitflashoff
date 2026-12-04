import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const CATEGORIES: Record<string, { title: string; category: string }> = {
  mammals: { title: "Catégorie:Mammifère", category: "Animaux" },
  birds: { title: "Catégorie:Oiseau", category: "Animaux" },
  reptiles: { title: "Catégorie:Reptile", category: "Animaux" },
  fish: { title: "Catégorie:Poisson", category: "Animaux" },
  insects: { title: "Catégorie:Insecte", category: "Animaux" },
  plants: { title: "Catégorie:Plante", category: "Nature" },
  countries: { title: "Catégorie:Pays", category: "Géographie" },
  cities: { title: "Catégorie:Ville", category: "Géographie" },
  monuments: { title: "Catégorie:Monument", category: "Monuments" },
  civilizations: { title: "Catégorie:Civilisation", category: "Histoire" },
  historical_people: { title: "Catégorie:Personnalité_historique", category: "Histoire" },
  scientists: { title: "Catégorie:Scientifique", category: "Sciences" },
  inventions: { title: "Catégorie:Invention", category: "Inventions" },
  planets: { title: "Catégorie:Planète", category: "Espace" },
  stars: { title: "Catégorie:Étoile", category: "Espace" },
  historical_events: { title: "Catégorie:Événement_historique", category: "Histoire" },
  sports: { title: "Catégorie:Sport", category: "Sports" },
  films: { title: "Catégorie:Film", category: "Cinéma" },
  mythology: { title: "Catégorie:Mythologie", category: "Mythologie" },
  geography: { title: "Catégorie:Géographie", category: "Géographie" },
  armed_forces: { title: "Catégorie:Forces armées", category: "Armées et guerres" },
  military_aircraft: { title: "Catégorie:Avion militaire", category: "Armées et guerres" },
  wars: { title: "Catégorie:Guerre", category: "Armées et guerres" },
  automobiles: { title: "Catégorie:Automobile", category: "Transports" },
  aircraft: { title: "Catégorie:Avion", category: "Transports" },
  motorcycles: { title: "Catégorie:Motocyclette", category: "Transports" },
  helicopters: { title: "Catégorie:Hélicoptère", category: "Transports" },
  trucks: { title: "Catégorie:Camion", category: "Transports" },
  rail_transport: { title: "Catégorie:Transport ferroviaire", category: "Transports" },
  ships: { title: "Catégorie:Navire", category: "Transports" },
};

const clean = (value: unknown) =>
  String(value ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&#160;/g, " ").replace(/\s+/g, " ").trim();

const slugify = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 180);

async function wiki(url: URL) {
  const response = await fetch(url, {
    headers: { "User-Agent": "OMNIDEX/1.0 (encyclopedia card catalog; contact: project administrator)" },
    next: { revalidate: 0 },
  });
  if (!response.ok) throw new Error(`Wikimedia API error: ${response.status}`);
  return response.json();
}

export async function POST(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    if (!token) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !anonKey) return NextResponse.json({ error: "Configuration Supabase manquante." }, { status: 500 });

    const headers = { apikey: anonKey, Authorization: `Bearer ${token}` };
    const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, { headers, cache: "no-store" });
    if (!authResponse.ok) return NextResponse.json({ error: "Session expirée. Reconnecte-toi." }, { status: 401 });
    const authUser = await authResponse.json();
    const profileResponse = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${authUser.id}&select=role`, { headers, cache: "no-store" });
    if (!profileResponse.ok) return NextResponse.json({ error: "Vérification du rôle impossible." }, { status: 403 });
    const profiles = await profileResponse.json();
    if (!["founder", "admin", "developer"].includes(profiles?.[0]?.role)) {
      return NextResponse.json({ error: "Import réservé au fondateur, aux administrateurs et développeurs." }, { status: 403 });
    }

    const body = await request.json();
    const key = String(body.categoryKey || "");
    const selected = CATEGORIES[key];
    if (!selected) return NextResponse.json({ error: "Catégorie inconnue." }, { status: 400 });
    const categoryTitle = typeof body.categoryTitle === "string" && body.categoryTitle.startsWith("Catégorie:") && body.categoryTitle.length <= 240 ? body.categoryTitle : selected.title;
    const continuation = typeof body.continue === "string" ? body.continue : "";

    const membersUrl = new URL("https://fr.wikipedia.org/w/api.php");
    membersUrl.search = new URLSearchParams({
      action: "query", list: "categorymembers", cmtitle: categoryTitle,
      cmtype: "page|subcat", cmnamespace: "0|14", cmprop: "ids|title|type", cmlimit: "50",
      format: "json", formatversion: "2", origin: "*",
      ...(continuation ? { cmcontinue: continuation } : {}),
    }).toString();
    const membersData = await wiki(membersUrl);
    const allMembers = membersData?.query?.categorymembers ?? [];
    const members = allMembers.filter((item: any) => item.ns === 0);
    const subcategories = allMembers.filter((item: any) => item.ns === 14).map((item: any) => item.title as string).filter((title: string) => !/(maintenance|wikipédia|article|ébauche|portail|projet|modèle|homonymie|page à|catégorie par)/i.test(title));
    if (!members.length) {
      return NextResponse.json({ category: selected.category, categoryTitle, scanned: 0, imported: 0, duplicates: 0, subcategories, continue: membersData?.continue?.cmcontinue ?? null, done: !membersData?.continue?.cmcontinue });
    }

    const pageIds = members.map((item: any) => item.pageid).join("|");
    const detailUrl = new URL("https://fr.wikipedia.org/w/api.php");
    detailUrl.search = new URLSearchParams({
      action: "query", pageids: pageIds, prop: "extracts|pageimages|revisions",
      exintro: "1", exsentences: "3", explaintext: "1",
      piprop: "name|thumbnail", pilicense: "free", pithumbsize: "800",
      rvprop: "ids|timestamp", format: "json", formatversion: "2",
    }).toString();
    const detailData = await wiki(detailUrl);
    const pages = (detailData?.query?.pages ?? []).filter((page: any) => page && !page.missing && page.ns === 0 && page.extract?.trim());

    const fileTitles = [...new Set(pages.map((page: any) => page.pageimage ? `File:${page.pageimage}` : null).filter(Boolean))] as string[];
    const imageMeta = new Map<string, any>();
    if (fileTitles.length) {
      const commonsUrl = new URL("https://commons.wikimedia.org/w/api.php");
      commonsUrl.search = new URLSearchParams({
        action: "query", titles: fileTitles.join("|"), prop: "imageinfo",
        iiprop: "url|extmetadata", iiurlwidth: "800",
        iiextmetadatamultilang: "1",
        format: "json", formatversion: "2",
      }).toString();
      const commonsData = await wiki(commonsUrl);
      for (const file of commonsData?.query?.pages ?? []) {
        const info = file.imageinfo?.[0];
        if (info) imageMeta.set(file.title.replace(/^File:/, ""), info);
      }
    }

    const rows = pages.map((page: any) => {
      const revision = page.revisions?.[0];
      const imageInfo = page.pageimage ? imageMeta.get(page.pageimage) : null;
      const metadata = imageInfo?.extmetadata ?? {};
      const license = clean(metadata.LicenseShortName?.value);
      const artist = clean(metadata.Artist?.value);
      const credit = clean(metadata.Credit?.value);
      const imageAttribution = [artist, credit].filter(Boolean).join(" · ");
      const imageUrl = imageInfo && license ? (imageInfo.thumburl || imageInfo.url || null) : null;
      const description = clean(page.extract).slice(0, 1800);
      return {
        slug: `wiki-fr-${page.pageid}-${slugify(page.title)}`,
        name: page.title,
        category: selected.category,
        description,
        image_url: imageUrl,
        rarity: "common",
        is_active: true,
        is_chromatic_eligible: false,
        created_by: authUser.id,
        source_provider: "wikipedia",
        source_page_id: page.pageid,
        source_title: page.title,
        source_url: `https://fr.wikipedia.org/?curid=${page.pageid}`,
        source_language: "fr",
        source_revision_id: revision?.revid ?? null,
        source_revision_timestamp: revision?.timestamp ?? null,
        source_license: "CC BY-SA 4.0",
        attribution: `Extrait de Wikipédia — « ${page.title} ». Auteurs : historique de l’article (https://fr.wikipedia.org/w/index.php?curid=${page.pageid}&action=history). Licence CC BY-SA 4.0 : https://creativecommons.org/licenses/by-sa/4.0/`,
        image_source_url: imageInfo?.descriptionurl || null,
        image_license: license || null,
        image_license_url: clean(metadata.LicenseUrl?.value) || null,
        image_attribution: imageAttribution || null,
      };
    });

    let imported = 0;
    if (rows.length) {
      const insertResponse = await fetch(
        `${supabaseUrl}/rest/v1/cards?on_conflict=source_provider,source_language,source_page_id`,
        {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "application/json",
            Prefer: "resolution=ignore-duplicates,return=representation",
          },
          body: JSON.stringify(rows),
        },
      );
      if (!insertResponse.ok) {
        const detail = await insertResponse.text();
        return NextResponse.json({ error: `Insertion Supabase impossible: ${detail.slice(0, 500)}` }, { status: 502 });
      }
      const inserted = await insertResponse.json();
      imported = Array.isArray(inserted) ? inserted.length : 0;
    }

    const next = membersData?.continue?.cmcontinue ?? null;
    return NextResponse.json({
      category: selected.category, categoryTitle, scanned: members.length, processed: rows.length,
      imported, duplicates: Math.max(0, rows.length - imported), subcategories,
      continue: next, done: !next,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Erreur pendant l'import Wikipédia." }, { status: 500 });
  }
}
