"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  supabase,
  type CatRow,
  type CatSex,
  publicUrlFor,
  isSupabaseConfigured,
  MISSING_ENV_MESSAGE,
} from "@/lib/supabase";
import {
  broadcastTick,
  broadcastToy,
  joinRoom,
  makeClientId,
  type TickPayload,
  type ToyPayload,
} from "@/lib/realtime";
import type { RealtimeChannel } from "@supabase/supabase-js";

type Cat = {
  id: string;
  url: string;
  nickname: string | null;
  message: string | null;
  sex: CatSex;
  likes: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  size: number;
  flipped: boolean;
  toyChasing: boolean;
  breathPhase: number;
};

type Toy = {
  ownerId: string;
  x: number;
  y: number;
  expiresAt: number;
};

const MAX_CATS = 50;
const POPULAR_THRESHOLD = 5;
const CAT_SIZE = 120;
const TOY_RADIUS = 240;
const TOY_LIFE_MS = 1200;
const TOY_BROADCAST_MS = 100;
const TOY_MAX_USERS = 10;
const LIKED_KEY = "catfield_liked";
const WORLD_W = 1800;
const WORLD_H = 1800;
const ZOOM_MAX_FACTOR = 4; // max zoom = coverZoom * factor

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function loadLikedSet(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(LIKED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveLikedSet(s: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LIKED_KEY, JSON.stringify([...s]));
  } catch {
    /* ignore */
  }
}

function makeInitial(row: CatRow): Cat {
  const x = rand(0.05, 0.95) * WORLD_W;
  const y = rand(0.18, 0.82) * WORLD_H;
  return {
    id: row.id,
    url: publicUrlFor(row.image_path),
    nickname: row.nickname,
    message: row.message,
    sex: row.sex,
    likes: row.likes ?? 0,
    x,
    y,
    targetX: x,
    targetY: y,
    size: CAT_SIZE,
    flipped: Math.random() < 0.5,
    toyChasing: false,
    breathPhase: Math.random() * Math.PI * 2,
  };
}

export function CatField() {
  const [cats, setCats] = useState<Cat[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [toys, setToys] = useState<Toy[]>([]);
  const [toyMode, setToyMode] = useState(false);
  const [toyBlockedNotice, setToyBlockedNotice] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [pendingLike, setPendingLike] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [isLeader, setIsLeader] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const catsRef = useRef<Cat[]>([]);
  const toysRef = useRef<Toy[]>([]);
  const isLeaderRef = useRef(false);
  const lastToyBroadcastRef = useRef(0);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    dist: number;
    mid: { x: number; y: number };
    zoom: number;
    pan: { x: number; y: number };
  } | null>(null);

  const clientId = useMemo(() => makeClientId(), []);

  useEffect(() => {
    catsRef.current = cats;
  }, [cats]);
  useEffect(() => {
    toysRef.current = toys;
  }, [toys]);
  useEffect(() => {
    isLeaderRef.current = isLeader;
  }, [isLeader]);

  useEffect(() => {
    setLiked(loadLikedSet());
    if (typeof window !== "undefined") {
      setIsCoarsePointer(window.matchMedia("(pointer: coarse)").matches);
    }
  }, []);

  // Track viewport size for fit-cover zoom and pan clamping
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const apply = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setViewport((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    apply();
    const obs = new ResizeObserver(apply);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Zoom presets: contain (whole world visible) <= cover (fills viewport) <= max
  const containZoom = useMemo(() => {
    if (viewport.w === 0 || viewport.h === 0) return 1;
    return Math.min(viewport.w / WORLD_W, viewport.h / WORLD_H);
  }, [viewport.w, viewport.h]);

  const coverZoom = useMemo(() => {
    if (viewport.w === 0 || viewport.h === 0) return 1;
    return Math.max(viewport.w / WORLD_W, viewport.h / WORLD_H);
  }, [viewport.w, viewport.h]);

  // Center the world if it's smaller than viewport along an axis;
  // otherwise clamp pan so the world doesn't drift past viewport edges.
  const clampPan = useCallback(
    (px: number, py: number, z: number) => {
      const worldW = WORLD_W * z;
      const worldH = WORLD_H * z;
      let x: number;
      let y: number;
      if (worldW <= viewport.w) {
        x = (viewport.w - worldW) / 2;
      } else {
        x = Math.max(viewport.w - worldW, Math.min(0, px));
      }
      if (worldH <= viewport.h) {
        y = (viewport.h - worldH) / 2;
      } else {
        y = Math.max(viewport.h - worldH, Math.min(0, py));
      }
      return { x, y };
    },
    [viewport.w, viewport.h],
  );

  // Initialize at coverZoom (fills viewport); subsequent viewport changes re-clamp pan
  const initializedRef = useRef(false);
  useEffect(() => {
    if (viewport.w === 0 || viewport.h === 0) return;
    if (!initializedRef.current) {
      initializedRef.current = true;
      setZoom(coverZoom);
      setPan(clampPan(0, 0, coverZoom));
      return;
    }
    setZoom((z) => Math.max(containZoom, Math.min(coverZoom * ZOOM_MAX_FACTOR, z)));
    setPan((p) => clampPan(p.x, p.y, zoom));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coverZoom, containZoom]);

  // Load cats from DB
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!isSupabaseConfigured) {
        setErr(MISSING_ENV_MESSAGE);
        setLoaded(true);
        return;
      }
      const { data, error } = await supabase
        .from("cats")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(MAX_CATS);

      if (!alive) return;
      if (error) {
        setErr(error.message);
        setLoaded(true);
        return;
      }

      const rows = (data ?? []) as CatRow[];
      const shuffled = [...rows].sort(() => Math.random() - 0.5);
      setCats(shuffled.map((r) => makeInitial(r)));
      setLoaded(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Realtime channel: presence (leader election) + tick + toy broadcast
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const ch = joinRoom(clientId, {
      onPresence: (ids) => {
        if (ids.length === 0) {
          setIsLeader(true);
          return;
        }
        const leader = [...ids].sort()[0];
        setIsLeader(leader === clientId);
      },
      onTick: (p: TickPayload) => {
        if (isLeaderRef.current) return;
        setCats((prev) => {
          const map = new Map(p.cats.map((t) => [t.id, t]));
          return prev.map((c) => {
            const t = map.get(c.id);
            if (!t) return c;
            // Track leader's current position as our target. Snap only when
            // we drift far apart (initial spawn or hidden-tab catch-up).
            const dist = Math.hypot(t.x - c.x, t.y - c.y);
            const snap = dist > 250;
            return {
              ...c,
              x: snap ? t.x : c.x,
              y: snap ? t.y : c.y,
              targetX: t.x,
              targetY: t.y,
              flipped: t.f,
              toyChasing: t.c,
            };
          });
        });
        setToys(p.toys);
      },
      onToy: (p: ToyPayload) => {
        setToys((prev) => {
          const filtered = prev.filter((t) => t.ownerId !== p.ownerId);
          return [...filtered, p];
        });
      },
    });
    channelRef.current = ch;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(ch);
    };
  }, [clientId]);

  // Postgres changes: insert / delete / update (likes)
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const ch = supabase
      .channel("cats-db")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "cats" },
        (payload) => {
          const row = payload.new as CatRow;
          setCats((prev) => {
            if (prev.find((c) => c.id === row.id)) return prev;
            return [...prev, makeInitial(row)];
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "cats" },
        (payload) => {
          const row = payload.old as Partial<CatRow>;
          if (!row.id) return;
          setCats((prev) => prev.filter((c) => c.id !== row.id));
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "cats" },
        (payload) => {
          const row = payload.new as CatRow;
          setCats((prev) =>
            prev.map((c) =>
              c.id === row.id ? { ...c, likes: row.likes ?? c.likes } : c,
            ),
          );
        },
      );
    void ch.subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, []);

  // Leader broadcasts tick at ~2.5Hz
  useEffect(() => {
    if (!isLeader) return;
    const id = setInterval(() => {
      const ch = channelRef.current;
      if (!ch) return;
      broadcastTick(ch, {
        cats: catsRef.current.map((c) => ({
          id: c.id,
          x: c.x,
          y: c.y,
          tx: c.targetX,
          ty: c.targetY,
          s: "walk",
          u: 0,
          f: c.flipped,
          c: c.toyChasing,
        })),
        toys: toysRef.current,
        leaderId: clientId,
        ts: Date.now(),
      });
    }, 200);
    return () => clearInterval(id);
  }, [isLeader, clientId]);

  // Behaviour picker (leader only): wander or chase opposite sex
  useEffect(() => {
    if (!isLeader) return;
    if (cats.length === 0) return;
    const id = setInterval(() => {
      setCats((prev) =>
        prev.map((c) => {
          if (c.toyChasing) return c; // toy takes priority
          if (Math.random() >= 0.22) return c;
          const roll = Math.random();
          if (roll < 0.35) {
            const mates = prev.filter(
              (o) => o.id !== c.id && o.sex !== c.sex,
            );
            if (mates.length > 0) {
              const mate = mates[Math.floor(Math.random() * mates.length)];
              const tx = mate.x + rand(-50, 50);
              const ty = mate.y + rand(-30, 30);
              return { ...c, targetX: tx, targetY: ty, flipped: tx < c.x };
            }
          }
          const tx = rand(0.05, 0.95) * WORLD_W;
          const ty = rand(0.18, 0.82) * WORLD_H;
          return { ...c, targetX: tx, targetY: ty, flipped: tx < c.x };
        }),
      );
    }, 2500);
    return () => clearInterval(id);
  }, [isLeader, cats.length]);

  // Toy expiry tick (any client): drop expired entries, untag chasing cats
  useEffect(() => {
    if (toys.length === 0) return;
    const id = setInterval(() => {
      const now = Date.now();
      setToys((prev) => {
        const valid = prev.filter((t) => t.expiresAt > now);
        if (valid.length === prev.length) return prev;
        if (valid.length === 0) {
          setCats((cprev) =>
            cprev.map((c) => (c.toyChasing ? { ...c, toyChasing: false } : c)),
          );
        }
        return valid;
      });
    }, 200);
    return () => clearInterval(id);
  }, [toys.length]);

  // Toy attraction (leader only): each cat targets the nearest toy within radius
  useEffect(() => {
    if (!isLeader || cats.length === 0) return;
    if (toys.length === 0) {
      setCats((prev) =>
        prev.map((c) => (c.toyChasing ? { ...c, toyChasing: false } : c)),
      );
      return;
    }
    setCats((prev) =>
      prev.map((c) => {
        let nearest: Toy | null = null;
        let bestDist = TOY_RADIUS;
        for (const t of toys) {
          const d = Math.hypot(t.x - c.x, t.y - c.y);
          if (d < bestDist) {
            bestDist = d;
            nearest = t;
          }
        }
        if (!nearest) {
          if (c.toyChasing) return { ...c, toyChasing: false };
          return c;
        }
        return {
          ...c,
          targetX: nearest.x + rand(-20, 20),
          targetY: nearest.y + rand(-20, 20),
          flipped: nearest.x < c.x,
          toyChasing: true,
        };
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toys, isLeader]);

  // Animation loop (everyone)
  useEffect(() => {
    if (cats.length === 0) return;
    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      setCats((prev) =>
        prev.map((c) => {
          const dx = c.targetX - c.x;
          const dy = c.targetY - c.y;
          const dist = Math.hypot(dx, dy);
          const speed = c.toyChasing ? 220 : 70;
          let nx = c.x;
          let ny = c.y;
          if (dist > 1) {
            const step = Math.min(dist, speed * dt);
            nx = c.x + (dx / dist) * step;
            ny = c.y + (dy / dist) * step;
          }
          return {
            ...c,
            x: nx,
            y: ny,
            breathPhase: c.breathPhase + dt * 1.8,
          };
        }),
      );
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [cats.length]);

  const sorted = useMemo(() => [...cats].sort((a, b) => a.y - b.y), [cats]);

  // Convert client coords -> field coords (inverse zoom/pan)
  const clientToField = useCallback(
    (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: (clientX - rect.left - pan.x) / zoom,
        y: (clientY - rect.top - pan.y) / zoom,
      };
    },
    [pan.x, pan.y, zoom],
  );

  const broadcastToyAt = useCallback(
    (clientX: number, clientY: number) => {
      const now = Date.now();
      if (now - lastToyBroadcastRef.current < TOY_BROADCAST_MS) return;
      lastToyBroadcastRef.current = now;
      const { x, y } = clientToField(clientX, clientY);
      const payload: ToyPayload = {
        ownerId: clientId,
        x,
        y,
        expiresAt: now + TOY_LIFE_MS,
      };
      setToys((prev) => {
        const filtered = prev.filter((t) => t.ownerId !== clientId);
        return [...filtered, payload];
      });
      const ch = channelRef.current;
      if (ch) broadcastToy(ch, payload);
    },
    [clientId, clientToField],
  );

  // Single-pointer drag for pan (when not in toy mode)
  const dragStartRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    pan: { x: number; y: number };
    moved: boolean;
  } | null>(null);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointersRef.current.size === 2) {
        const pts = [...pointersRef.current.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const mid = {
          x: (pts[0].x + pts[1].x) / 2,
          y: (pts[0].y + pts[1].y) / 2,
        };
        pinchStartRef.current = { dist, mid, zoom, pan: { ...pan } };
        dragStartRef.current = null;
      } else if (pointersRef.current.size === 1 && !toyMode) {
        dragStartRef.current = {
          pointerId: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          pan: { ...pan },
          moved: false,
        };
      }
    },
    [zoom, pan, toyMode],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (pointersRef.current.has(e.pointerId)) {
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (pointersRef.current.size >= 2 && pinchStartRef.current) {
        const pts = [...pointersRef.current.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const mid = {
          x: (pts[0].x + pts[1].x) / 2,
          y: (pts[0].y + pts[1].y) / 2,
        };
        const start = pinchStartRef.current;
        const ratio = dist / Math.max(1, start.dist);
        const newZoom = Math.max(
          containZoom,
          Math.min(coverZoom * ZOOM_MAX_FACTOR, start.zoom * ratio),
        );
        const el = containerRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const mxStart = start.mid.x - rect.left;
        const myStart = start.mid.y - rect.top;
        const mxNow = mid.x - rect.left;
        const myNow = mid.y - rect.top;
        const newPanX = mxNow - (newZoom / start.zoom) * (mxStart - start.pan.x);
        const newPanY = myNow - (newZoom / start.zoom) * (myStart - start.pan.y);
        const clamped = clampPan(newPanX, newPanY, newZoom);
        setZoom(newZoom);
        setPan(clamped);
        return;
      }
      if (toyMode) {
        broadcastToyAt(e.clientX, e.clientY);
        return;
      }
      // 1-finger pan
      const ds = dragStartRef.current;
      if (ds && ds.pointerId === e.pointerId) {
        const dx = e.clientX - ds.x;
        const dy = e.clientY - ds.y;
        if (!ds.moved && Math.hypot(dx, dy) > 4) ds.moved = true;
        if (ds.moved) {
          const np = clampPan(ds.pan.x + dx, ds.pan.y + dy, zoom);
          setPan(np);
        }
      }
    },
    [toyMode, broadcastToyAt, containZoom, coverZoom, clampPan, zoom],
  );

  const justDraggedRef = useRef(false);
  const onPointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    if (dragStartRef.current?.pointerId === e.pointerId) {
      if (dragStartRef.current.moved) {
        justDraggedRef.current = true;
        // Reset shortly so the synthetic click fired by this pointerup is swallowed
        window.setTimeout(() => (justDraggedRef.current = false), 100);
      }
      dragStartRef.current = null;
    }
  }, []);

  const resetView = useCallback(() => {
    setZoom(coverZoom);
    setPan(clampPan(0, 0, coverZoom));
  }, [coverZoom, clampPan]);

  const onFieldClick = useCallback(() => {
    if (justDraggedRef.current) return;
    if (selected) setSelected(null);
  }, [selected]);

  const handleLike = async (catId: string) => {
    if (liked.has(catId) || pendingLike.has(catId)) return;
    setPendingLike((s) => new Set(s).add(catId));
    setCats((prev) =>
      prev.map((c) => (c.id === catId ? { ...c, likes: c.likes + 1 } : c)),
    );
    const newLiked = new Set(liked).add(catId);
    setLiked(newLiked);
    saveLikedSet(newLiked);

    const { data, error } = await supabase.rpc("like_cat", { cat_id: catId });
    setPendingLike((s) => {
      const n = new Set(s);
      n.delete(catId);
      return n;
    });
    if (error) {
      console.error("[CatField] like_cat failed", error);
      setCats((prev) =>
        prev.map((c) =>
          c.id === catId ? { ...c, likes: Math.max(0, c.likes - 1) } : c,
        ),
      );
      const reverted = new Set(liked);
      reverted.delete(catId);
      setLiked(reverted);
      saveLikedSet(reverted);
      return;
    }
    if (typeof data === "number") {
      setCats((prev) =>
        prev.map((c) => (c.id === catId ? { ...c, likes: data } : c)),
      );
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative flex-1 w-full overflow-hidden"
      style={{
        backgroundImage: "url(/grass.avif)",
        backgroundSize: `${WORLD_W * zoom}px ${WORLD_H * zoom}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
        backgroundRepeat: "repeat",
        backgroundColor: "#6fc88a",
        cursor: toyMode ? "none" : "default",
        touchAction: "none",
      }}
      onClick={onFieldClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-30 pointer-events-none">
        <h1 className="text-xl font-semibold text-emerald-950/80 pointer-events-auto">
          🌿 catfield
        </h1>
        <div className="flex items-center gap-2 pointer-events-auto">
          {isCoarsePointer && Math.abs(zoom - coverZoom) > 0.01 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                resetView();
              }}
              className="px-3 py-2 rounded-full bg-white/90 text-emerald-800 text-sm font-medium shadow hover:bg-white"
              title="원래 크기로"
            >
              ⤺ 원래 크기
            </button>
          )}
          {!isCoarsePointer && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (toyMode) {
                  setToyMode(false);
                  return;
                }
                const others = toys.filter((t) => t.ownerId !== clientId).length;
                if (others >= TOY_MAX_USERS) {
                  setToyBlockedNotice(true);
                  window.setTimeout(() => setToyBlockedNotice(false), 3000);
                  return;
                }
                setToyMode(true);
              }}
              className={`px-4 py-2 rounded-full font-medium shadow transition ${
                toyMode
                  ? "bg-amber-400 text-amber-950 hover:bg-amber-300"
                  : "bg-white/90 text-emerald-800 hover:bg-white"
              }`}
              title="장난감을 들고 커서로 흔들어 가까운 고양이를 부릅니다."
            >
              {toyMode ? "장난감 내려놓기" : "🪶 장난감 들기"}
            </button>
          )}
          <a
            href="/upload"
            className="px-4 py-2 rounded-full bg-white/90 text-emerald-800 font-medium shadow hover:bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            + 고양이 등록
          </a>
        </div>
      </div>

      {toyBlockedNotice && (
        <div
          className="absolute top-20 left-1/2 -translate-x-1/2 z-40 bg-zinc-900/85 text-white text-sm px-4 py-2 rounded-full shadow-lg pointer-events-none"
          role="status"
        >
          장난감을 사용하는 사람이 너무 많아요. 기다려주세요.
        </div>
      )}

      <div
        className="absolute top-0 left-0"
        style={{
          width: WORLD_W,
          height: WORLD_H,
          backgroundImage: "url(/grass.avif)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: "0 0",
          willChange: "transform",
        }}
      >
      {loaded && cats.length === 0 && !err && (
        <div className="absolute inset-0 flex items-center justify-center text-emerald-900/70">
          등록된 고양이가 없습니다. 첫 번째로 등록해주세요.
        </div>
      )}

      {err && (
        <div className="absolute inset-0 flex items-center justify-center text-red-700 text-sm px-4 text-center">
          {err}
        </div>
      )}

      {toys.map((t) => (
        <div
          key={t.ownerId}
          className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none text-3xl drop-shadow"
          style={{ left: t.x, top: t.y, zIndex: 25 }}
          aria-hidden="true"
        >
          🪶
        </div>
      ))}

      {sorted.map((c) => {
        const breath = 1 + Math.sin(c.breathPhase) * 0.02;
        const moving =
          Math.hypot(c.targetX - c.x, c.targetY - c.y) > 2;
        const wobble = moving
          ? Math.sin(c.breathPhase * 3) * (c.toyChasing ? 6 : 4)
          : 0;
        const scaleX = c.flipped ? -breath : breath;
        const popular = c.likes >= POPULAR_THRESHOLD;
        const isLiked = liked.has(c.id);

        return (
          <div
            key={c.id}
            className="absolute select-none cursor-pointer"
            style={{
              left: c.x,
              top: c.y,
              width: c.size,
              height: c.size,
              transform: "translate(-50%, -100%)",
              zIndex: selected === c.id ? 999 : Math.floor(c.y),
            }}
            onClick={(e) => {
              e.stopPropagation();
              setSelected((cur) => (cur === c.id ? null : c.id));
            }}
          >
            <div
              className="absolute left-1/2 bottom-0 -translate-x-1/2 rounded-[50%] bg-black/20 blur-sm"
              style={{
                width: c.size * 0.55,
                height: c.size * 0.12,
              }}
            />
            <img
              src={c.url}
              alt={c.nickname ?? "cat"}
              draggable={false}
              className="absolute inset-0 w-full h-full object-contain"
              style={{
                transform: `translateY(${wobble * 0.25}px) scale(${scaleX}, ${breath}) rotate(${wobble * 0.5}deg)`,
                transformOrigin: "bottom center",
                filter: popular
                  ? "drop-shadow(0 0 14px rgba(250, 204, 21, 0.85)) drop-shadow(0 2px 4px rgba(0,0,0,0.15))"
                  : "drop-shadow(0 2px 4px rgba(0,0,0,0.15))",
              }}
            />
            {selected === c.id && (
              <div
                className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 min-w-[200px] max-w-[260px] bg-white rounded-2xl shadow-xl px-4 py-3 text-left"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-semibold text-zinc-900 text-sm">
                    {c.nickname || "익명"}
                  </span>
                  <span
                    className={`text-xs ${c.sex === "female" ? "text-rose-500" : "text-sky-500"}`}
                  >
                    {c.sex === "female" ? "♀" : "♂"}
                  </span>
                  {popular && (
                    <span className="text-xs text-amber-500" title="인기 고양이">
                      ★
                    </span>
                  )}
                </div>
                <p className="text-sm text-zinc-800 whitespace-pre-wrap break-words mb-3">
                  {c.message || (
                    <span className="text-zinc-400">남긴 메시지가 없습니다.</span>
                  )}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleLike(c.id);
                  }}
                  disabled={isLiked || pendingLike.has(c.id)}
                  className={`w-full inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
                    isLiked
                      ? "bg-rose-100 text-rose-600 cursor-default"
                      : "bg-rose-500 text-white hover:bg-rose-600"
                  }`}
                >
                  <span>{isLiked ? "♥" : "♡"}</span>
                  <span>{c.likes}</span>
                </button>
                <div className="absolute left-1/2 -translate-x-1/2 top-full w-0 h-0 border-l-8 border-r-8 border-t-8 border-l-transparent border-r-transparent border-t-white" />
              </div>
            )}
          </div>
        );
      })}
      </div>
    </div>
  );
}
