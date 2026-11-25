// 쿠팡 파트너스 링크(coupang_links.csv)를 생활청약·생활지원 Threads 글에 하루 한 번만 붙인다. 생활건강은 절대 붙이지 않는다.
// 기록 파일 없이 날짜로 정한다: 재실행해도 같은 글·같은 링크가 나와 alreadyPosted 중복 검사가 그대로 통하고, 날마다 링크가 돌아간다.
import type {Slot} from './planned.js';
export type CoupangLink = { id: string; account: string; topic: string; label: string; url: string };
export const DISCLOSURE = '📢 이 게시물은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.';
// 같은 묶음의 topic은 같은 글에 어울린다(청약: 이사·입주 준비 / 지원: 임신·출산·육아). 표에 없는 topic은 그 낱말 자체로 찾는다.
const MOVE = /이사|이삿짐|입주(?!자)|청소(?!년)|수납|인테리어/;
const BABY = /출산|육아|아동|임신|임산부|산모|영유아|신생아|아기/;
const TOPICS: Record<string, RegExp> = { 이사: MOVE, 입주청소: MOVE, 수납: MOVE, 인테리어: MOVE, 입주: MOVE, 육아: BABY, 출산: BABY };
const matches = (link: CoupangLink, text: string) => (TOPICS[link.topic] ?? new RegExp(link.topic)).test(text);

export function parseLinks(csv: string): CoupangLink[] {
  const [header, ...rows] = csv.replace(/^﻿/, '').trim().split(/\r?\n/);
  const keys = header.split(',');
  return rows.map(row => Object.fromEntries(row.split(',').map((v, i) => [keys[i], v.trim()])))
    .filter(r => r.active === '1' && /^https:\/\/link\.coupang\.com\/a\/[A-Za-z0-9]+$/.test(r.url) && r.label && r.topic)
    .map(r => ({ id: r.id, account: r.account, topic: r.topic, label: r.label, url: r.url }));
}

// 그날 글 중 링크를 붙일 한 개: 첫 줄(주제)이 맞는 글을 먼저, 없으면 본문이 맞는 첫 글. 맞는 글이 없으면 null.
export function pickCoupang(account: string, day: { slot: Slot; text: string | null }[], date: string, links: CoupangLink[]): { slot: Slot; link: CoupangLink } | null {
  if (account !== 'cheongyak' && account !== 'jiwon') return null;
  const pool = links.filter(l => l.account === account);
  const fits = (text: string) => pool.filter(l => matches(l, text)).sort((a, b) => a.id.localeCompare(b.id));
  const post = day.find(p => p.text && fits(p.text.split('\n')[0]).length) ?? day.find(p => p.text && fits(p.text).length);
  if (!post?.text) return null;
  const candidates = fits(post.text);
  return { slot: post.slot, link: candidates[Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000) % candidates.length] };
}

// 첫 줄 대가성 문구 → 본문 → 마지막 줄 링크. 500자를 넘으면 사실 줄을 긴 것부터 뺀다(fitLines와 같은 방식). 못 맞추면 null(링크 없이 원래 글로 올림).
export function addCoupang(text: string, link: CoupangLink): string | null {
  const lines = text.split('\n');
  if (lines.length < 5) return null;
  const head = [DISCLOSURE, lines[0]], facts = lines.slice(1, -3), tail = [...lines.slice(-3), `함께 준비하면 좋은 것: ${link.label} ${link.url}`];
  const build = () => [...head, ...facts, ...tail].join('\n');
  while ([...build()].length > 500 && facts.length > 1) facts.splice(facts.findIndex(x => x.length === Math.max(...facts.map(f => f.length))), 1);
  return [...build()].length <= 500 ? build() : null;
}
