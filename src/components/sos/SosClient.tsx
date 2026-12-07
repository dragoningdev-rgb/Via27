"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Landmark,
  Pencil,
  PhoneCall,
  ShieldAlert,
  WifiOff,
} from "lucide-react";

import type { SosCategory, SosContact } from "@/types/database";

const CONTACTS_CACHE_KEY = "via27_sos_contacts_v1";
const PASSPORT_STORAGE_KEY = "via27_passport_vault_v1";

interface PassportEntry {
  holder: string;
  englishName: string;
  passportNumber: string;
  expiryDate: string;
}

interface PassportVault {
  userA: PassportEntry;
  userB: PassportEntry;
}

const DEFAULT_PASSPORT_VAULT: PassportVault = {
  userA: {
    holder: "용중 👦",
    englishName: "",
    passportNumber: "",
    expiryDate: "",
  },
  userB: {
    holder: "아리 👧",
    englishName: "",
    passportNumber: "",
    expiryDate: "",
  },
};

// Built-in offline safety fallback matching 004_survival_toolkit.sql seeds
const FALLBACK_CONTACTS: SosContact[] = [
  {
    id: "offline-112",
    category: "emergency",
    title: "유럽 통합 긴급신고 (경찰·소방·구급)",
    phone: "112",
    address_or_details: "이탈리아 · 스위스 · 프랑스 전역 공통 (EU 112)",
    memo: "무료 긴급전화, 영어로 사건 위치와 상황 전달 가능",
    sort_order: 10,
    created_at: "",
  },
  {
    id: "offline-mofa",
    category: "emergency",
    title: "24시간 외교부 영사콜센터",
    phone: "+82-2-3210-0404",
    address_or_details: "대한민국 외교부 24시간 긴급 영사 지원",
    memo: "여권 분실, 소매치기, 사건·사고 발생 시 한국어 24시간 상담",
    sort_order: 20,
    created_at: "",
  },
  {
    id: "offline-rome",
    category: "embassy",
    title: "주이탈리아 대한민국 대사관 (로마)",
    phone: "+39-06-802461",
    address_or_details: "Via Barnaba Oriani 30, 00197 Roma",
    memo: "업무시간 외 긴급전화: +39-335-185-0499 (로마·나폴리·남부 관할)",
    sort_order: 30,
    created_at: "",
  },
  {
    id: "offline-bern",
    category: "embassy",
    title: "주스위스 대한민국 대사관 (베른)",
    phone: "+41-31-356-2444",
    address_or_details: "Kalcheggweg 38, 3006 Bern",
    memo: "업무시간 외 긴급전화: +41-79-897-4086 (그린델발트·인터라켄 관할)",
    sort_order: 40,
    created_at: "",
  },
  {
    id: "offline-paris",
    category: "embassy",
    title: "주프랑스 대한민국 대사관 (파리)",
    phone: "+33-1-4753-0101",
    address_or_details: "125 Rue de Grenelle, 75007 Paris",
    memo: "업무시간 외 긴급전화: +33-6-8028-5396 (파리·안시 관할)",
    sort_order: 50,
    created_at: "",
  },
  {
    id: "offline-tw",
    category: "card_block",
    title: "트래블월렛 분실·도난 정지",
    phone: "+82-2-522-0400",
    address_or_details: "트래블월렛 앱 → 내 지갑 → 카드 일시정지 / 분실신고 즉시 가능",
    memo: "앱에서 1초 만에 카드 잠금(OFF) 후 고객센터 연락 권장",
    sort_order: 60,
    created_at: "",
  },
  {
    id: "offline-shinhan",
    category: "card_block",
    title: "신한카드 (쏠트래블) 해외 분실 정지",
    phone: "+82-2-3420-7000",
    address_or_details: "신한 SOL페이 앱 → 카드 분실신고 또는 해외 직통 24시간",
    memo: "국내 대표 1544-7200 / 해외 전용 +82-2-3420-7000",
    sort_order: 70,
    created_at: "",
  },
];

function maskPassport(num: string): string {
  const cleaned = num.trim();
  if (!cleaned) return "미입력";
  if (cleaned.length <= 3) return "•••";
  return `${cleaned.slice(0, 2)}${"•".repeat(Math.max(4, cleaned.length - 4))}${cleaned.slice(-2)}`;
}

function sanitizeTel(phone: string): string {
  return phone.replace(/[^+\d]/g, "");
}

const SECTION_CONFIG: {
  category: SosCategory;
  title: string;
  icon: typeof ShieldAlert;
}[] = [
  { category: "emergency", title: "긴급 신고 & 영사콜센터", icon: ShieldAlert },
  { category: "embassy", title: "재외공관 (이탈리아 · 스위스 · 프랑스)", icon: Landmark },
  { category: "card_block", title: "카드 분실·도난 즉시 정지", icon: CreditCard },
];

export function SosClient() {
  const [contacts, setContacts] = useState<SosContact[]>(FALLBACK_CONTACTS);
  const [offlineCached, setOfflineCached] = useState(false);

  // Passport Vault (device-local only)
  const [vault, setVault] = useState<PassportVault>(DEFAULT_PASSPORT_VAULT);
  const [revealed, setRevealed] = useState<{ a: boolean; b: boolean }>({
    a: false,
    b: false,
  });
  const [editingVault, setEditingVault] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    // 1. Load cached SOS contacts & passport vault from localStorage immediately
    try {
      const cachedRaw = window.localStorage.getItem(CONTACTS_CACHE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as SosContact[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setContacts(parsed);
          setOfflineCached(true);
        }
      }
      const passportRaw = window.localStorage.getItem(PASSPORT_STORAGE_KEY);
      if (passportRaw) {
        const parsedVault = JSON.parse(passportRaw) as PassportVault;
        if (parsedVault?.userA && parsedVault?.userB) {
          setVault(parsedVault);
        }
      }
    } catch {
      // Ignore storage parse issues
    }

    // 2. Refresh from server when online and persist to localStorage
    let cancelled = false;
    async function syncContacts() {
      try {
        const res = await fetch("/api/sos", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { contacts?: SosContact[] };
        if (!cancelled && Array.isArray(data.contacts) && data.contacts.length > 0) {
          setContacts(data.contacts);
          setOfflineCached(true);
          try {
            window.localStorage.setItem(
              CONTACTS_CACHE_KEY,
              JSON.stringify(data.contacts)
            );
          } catch {
            // Ignore quota errors
          }
        }
      } catch {
        // Offline mode: fallback / cached data already active
      }
    }

    void syncContacts();
    return () => {
      cancelled = true;
    };
  }, []);

  function saveVault(next: PassportVault) {
    setVault(next);
    try {
      window.localStorage.setItem(PASSPORT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }

  async function handleCopy(key: string, text: string) {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard not available
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-rise-text">
            오프라인 지원 · 1탭 긴급전화 &amp; 기기 전용 여권 금고
          </p>
          <h1 className="text-xl font-bold text-ink-primary mt-0.5">
            SOS 비상 카드
          </h1>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-drop-bg text-drop-text border border-drop-border self-start sm:self-auto">
          <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{offlineCached ? "오프라인 캐시 저장됨" : "오프라인 기본 데이터 활성"}</span>
        </span>
      </div>

      {/* Secure Device-Local Passport Vault */}
      <section className="rounded-2xl bg-surface border border-border p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink-primary">
              🛂 여권 정보 금고 (기기 내 로컬 저장)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              면세 환급·기차 검표 시 빠르게 확인하세요. 서버로 전송되지 않고 이 기기에만 저장됩니다.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setEditingVault((prev) => !prev)}
            className="h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-subtle text-xs font-semibold text-ink-secondary inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{editingVault ? "완료" : "입력·편집"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {(["userA", "userB"] as const).map((slot) => {
            const entry = vault[slot];
            const isShown = slot === "userA" ? revealed.a : revealed.b;

            return (
              <div
                key={slot}
                className="rounded-xl bg-surface-subtle border border-border/80 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-ink-primary">
                    {entry.holder}
                  </span>

                  {!editingVault && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealed((prev) => ({
                            ...prev,
                            [slot === "userA" ? "a" : "b"]: !isShown,
                          }))
                        }
                        aria-label={isShown ? "여권번호 숨기기" : "여권번호 보기"}
                        className="h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-white text-xs font-medium text-ink-secondary inline-flex items-center gap-1 cursor-pointer"
                      >
                        {isShown ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>숨김</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>보기</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={!entry.passportNumber}
                        onClick={() =>
                          void handleCopy(slot, entry.passportNumber)
                        }
                        className="h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-white text-xs font-medium text-ink-secondary inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        {copiedKey === slot ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-drop-text" aria-hidden="true" />
                            <span className="text-drop-text">복사됨</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>복사</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {editingVault ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={entry.englishName}
                      onChange={(e) =>
                        saveVault({
                          ...vault,
                          [slot]: { ...entry, englishName: e.target.value.toUpperCase() },
                        })
                      }
                      placeholder="영문 성명 (예: KIM YONGJUNG)"
                      className="w-full h-10 px-3 rounded-lg border border-border-strong bg-surface text-base md:text-xs text-ink-primary focus:outline-none focus:border-brand"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={entry.passportNumber}
                        onChange={(e) =>
                          saveVault({
                            ...vault,
                            [slot]: {
                              ...entry,
                              passportNumber: e.target.value.toUpperCase(),
                            },
                          })
                        }
                        placeholder="여권번호 (M12345678)"
                        className="w-full h-10 px-3 rounded-lg border border-border-strong bg-surface text-base md:text-xs font-mono text-ink-primary num focus:outline-none focus:border-brand"
                      />
                      <input
                        type="date"
                        value={entry.expiryDate}
                        onChange={(e) =>
                          saveVault({
                            ...vault,
                            [slot]: { ...entry, expiryDate: e.target.value },
                          })
                        }
                        className="w-full h-10 px-2.5 rounded-lg border border-border-strong bg-surface text-base md:text-xs text-ink-primary num focus:outline-none focus:border-brand"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-ink-muted">여권번호</span>
                      <span className="font-mono text-sm font-bold text-ink-primary num">
                        {isShown
                          ? entry.passportNumber || "미입력"
                          : maskPassport(entry.passportNumber)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-ink-muted">영문 성명</span>
                      <span className="font-medium text-ink-secondary">
                        {entry.englishName || "미입력"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-ink-muted">만료일</span>
                      <span className="font-medium text-ink-secondary num">
                        {entry.expiryDate || "미입력"}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Emergency, Embassy, and Lost Card Sections */}
      <div className="space-y-5">
        {SECTION_CONFIG.map((section) => {
          const Icon = section.icon;
          const items = contacts.filter((c) => c.category === section.category);
          if (items.length === 0) return null;

          return (
            <section key={section.category} className="space-y-3">
              <div className="flex items-center gap-2">
                <Icon
                  className={`w-4 h-4 ${
                    section.category === "emergency"
                      ? "text-rise-text"
                      : "text-brand"
                  }`}
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-ink-primary">
                  {section.title}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {items.map((contact) => (
                  <article
                    key={contact.id}
                    className={`rounded-2xl bg-surface border p-4 flex flex-col justify-between gap-3 ${
                      section.category === "emergency"
                        ? "border-rise-border/80"
                        : "border-border"
                    }`}
                  >
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-ink-primary">
                        {contact.title}
                      </h3>
                      {contact.address_or_details && (
                        <p className="text-xs text-ink-secondary">
                          {contact.address_or_details}
                        </p>
                      )}
                      {contact.memo && (
                        <p className="text-xs text-ink-muted leading-relaxed">
                          {contact.memo}
                        </p>
                      )}
                    </div>

                    {contact.phone && (
                      <a
                        href={`tel:${sanitizeTel(contact.phone)}`}
                        className={`h-11 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors num ${
                          section.category === "emergency"
                            ? "bg-rise-text hover:bg-red-700 text-white"
                            : "bg-brand-soft hover:bg-blue-100 text-brand border border-atl-border"
                        }`}
                      >
                        <PhoneCall className="w-4 h-4" aria-hidden="true" />
                        <span>전화 걸기 ({contact.phone})</span>
                      </a>
                    )}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
