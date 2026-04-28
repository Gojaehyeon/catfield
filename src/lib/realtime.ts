"use client";

import { supabase } from "./supabase";
import type { RealtimeChannel } from "@supabase/supabase-js";

export const ROOM = "catfield-room";

export type TickCat = {
  id: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  s: "walk" | "idle" | "sleep" | "wheel";
  u: number; // stateUntil
  f: boolean; // flipped
  c: boolean; // toyChasing
};

export type ToyPayload = {
  ownerId: string;
  x: number;
  y: number;
  expiresAt: number;
};

export type TickPayload = {
  cats: TickCat[];
  toys: ToyPayload[];
  leaderId: string;
  ts: number;
};

export function makeClientId(): string {
  // sortable: timestamp + random suffix; lowest wins leader election
  const t = Date.now().toString(36).padStart(9, "0");
  const r = Math.random().toString(36).slice(2, 8);
  return `${t}-${r}`;
}

export type ChannelHandlers = {
  onTick: (p: TickPayload) => void;
  onToy: (p: ToyPayload) => void;
  onPresence: (clientIds: string[]) => void;
};

export function joinRoom(
  clientId: string,
  handlers: ChannelHandlers,
): RealtimeChannel {
  const channel = supabase.channel(ROOM, {
    config: {
      presence: { key: clientId },
      broadcast: { self: false },
    },
  });

  channel
    .on("broadcast", { event: "tick" }, ({ payload }) => {
      handlers.onTick(payload as TickPayload);
    })
    .on("broadcast", { event: "toy" }, ({ payload }) => {
      handlers.onToy(payload as ToyPayload);
    })
    .on("presence", { event: "sync" }, () => {
      const state = channel.presenceState();
      const ids = Object.keys(state);
      handlers.onPresence(ids);
    });

  channel.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      void channel.track({ client_id: clientId, joined_at: Date.now() });
    }
  });

  return channel;
}

export function broadcastTick(
  channel: RealtimeChannel,
  payload: TickPayload,
): void {
  void channel.send({ type: "broadcast", event: "tick", payload });
}

export function broadcastToy(
  channel: RealtimeChannel,
  payload: ToyPayload,
): void {
  void channel.send({ type: "broadcast", event: "toy", payload });
}
