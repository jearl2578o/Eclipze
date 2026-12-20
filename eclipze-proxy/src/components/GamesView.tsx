import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Gamepad2,
  RotateCcw,
  Trophy,
  Globe,
  Flag,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Search,
  Maximize2,
  Play,
  Cloud,
  Download,
  Loader2,
  Zap,
  Car,
  Crosshair,
  Puzzle,
  ExternalLink,
  RotateCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { ProxyNodeId } from '../types/proxy';
import { buildProxyRequestUrl } from '../utils/uvCodec';

interface GamesViewProps {
  onLaunchWebGame: (url: string, title?: string) => void;
  initialHighScores?: Record<string, number>;
  onSyncHighScores?: (scores: Record<string, number>) => void;
  hasMusicBar?: boolean;
}

type GameId =
  | '2048'
  | 'snake'
  | 'tetris'
  | 'minesweeper'
  | 'breakout'
  | 'flappy'
  | 'tictactoe'
  | 'memory'
  | 'aim'
  | 'typing';

interface UgsGameItem {
  id: string;
  name: string;
  path: string;
  category: string;
  thumbnail?: string;
}

const GAMES_LIST: Array<{ id: GameId; name: string; genre: string; summary: string }> = [
  { id: '2048', name: '2048 Neon', genre: 'Puzzle', summary: 'Slide and merge tiles to reach 2048.' },
  { id: 'snake', name: 'Neon Snake', genre: 'Arcade', summary: 'Classic snake with wrap-walls option.' },
  { id: 'tetris', name: 'Block Drop', genre: 'Puzzle', summary: 'Rotate and clear falling tetromino rows.' },
  { id: 'minesweeper', name: 'Minesweeper', genre: 'Logic', summary: 'Uncover safe tiles and flag hidden mines.' },
  { id: 'breakout', name: 'Brick Breaker', genre: 'Arcade', summary: 'Bounce the orb and shatter every brick.' },
  { id: 'flappy', name: 'Flappy Orbit', genre: 'Arcade', summary: 'Tap or press Space to thread cosmic pillars.' },
  { id: 'tictactoe', name: 'Tic-Tac-Toe AI', genre: 'Strategy', summary: 'Challenge an unbeatable Minimax AI.' },
  { id: 'memory', name: 'Memory Matrix', genre: 'Puzzle', summary: 'Match all symbol pairs in minimum moves.' },
  { id: 'aim', name: 'Reflex Aim Lab', genre: 'Skill', summary: '30-second precision target speed trainer.' },
  { id: 'typing', name: 'Velocity Type', genre: 'Skill', summary: 'Live WPM and accuracy speed benchmark.' },
];

const UGS_CATEGORIES = ['All', 'Arcade', 'Action', 'Retro', 'Sports', 'Racing & Run', 'Puzzle'];

type CloudCategory =
  | 'All'
  | 'Featured'
  | 'Shooters & BR'
  | 'Action & RPG'
  | 'Sandbox & Sports'
  | 'Arcade & Strategy';

interface CloudMethod {
  label: string;
  provider: string;
  url: string;
}

interface CloudGameItem {
  id: string;
  title: string;
  category: Exclude<CloudCategory, 'All' | 'Featured'>;
  featured?: boolean;
  accent: string;
  summary: string;
  methods: CloudMethod[];
  ugsFallback?: {
    label: string;
    path: string;
    name: string;
    category: string;
  };
}

const CLOUD_CATEGORIES: CloudCategory[] = [
  'All',
  'Featured',
  'Shooters & BR',
  'Action & RPG',
  'Sandbox & Sports',
  'Arcade & Strategy',
];

const CLOUD_GAMES_CATALOG: CloudGameItem[] = [
  {
    id: 'fortnite',
    title: 'Fortnite',
    category: 'Shooters & BR',
    featured: true,
    accent: 'from-emerald-600 to-teal-700',
    summary: 'Free-to-play Battle Royale, Zero Build, Blitz & Creative across 100% free cloud tiers.',
    methods: [
      { label: 'Method 1 · Xbox Cloud (Free)', provider: 'Xbox Free', url: 'https://play.xbox.com/products/BT5P2X999VH2/fortnite' },
      { label: 'Method 2 · GeForce NOW (Free Tier)', provider: 'GFN Free', url: 'https://play.geforcenow.com/games?game-id=46bfab06-d864-465d-9e56-2d9e45cdee0a' },
      { label: 'Method 3 · CloudMoon (Free Cloud)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.epicgames.fortnite/' },
      { label: 'Method 4 · GeForce NOW Web Lobby', provider: 'GFN Mall', url: 'https://play.geforcenow.com/mall/' },
      { label: 'Method 5 · Deadshot.io (Free Web BR)', provider: 'Deadshot', url: 'https://deadshot.io/' },
    ],
    ugsFallback: {
      label: '1v1.LOL Offline',
      path: 'UGS-Files/cl1v1lol.html',
      name: '1v1.LOL (Battle Royale Build)',
      category: 'Action',
    },
  },
  {
    id: 'roblox',
    title: 'Roblox',
    category: 'Sandbox & Sports',
    featured: true,
    accent: 'from-indigo-600 to-violet-700',
    summary: 'Free-to-play Roblox worlds streamed in-browser with zero downloads or paid tiers.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Cloud)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.roblox.client/' },
      { label: 'Method 2 · CloudMoon Alt (Free)', provider: 'CloudMoon VNG', url: 'https://web.cloudmoonapp.com/game/com.roblox.client.vnggames/' },
      { label: 'Method 3 · Roblox Official Web', provider: 'Roblox Web', url: 'https://www.roblox.com/charts' },
      { label: 'Method 4 · now.gg (Free Lobby)', provider: 'now.gg', url: 'https://now.gg/' },
      { label: 'Method 5 · Blockman Go (now.gg Free)', provider: 'Blockman Go', url: 'https://now.gg/apps/blockman-go-studio/8913/blockman-go.html' },
    ],
  },
  {
    id: 'genshin-impact',
    title: 'Genshin Impact',
    category: 'Action & RPG',
    featured: true,
    accent: 'from-sky-500 to-indigo-700',
    summary: 'Free open-world anime action RPG across CloudMoon, now.gg, and GeForce NOW Free Tier.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Cloud)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.miHoYo.GenshinImpact/' },
      { label: 'Method 2 · now.gg (Free Direct)', provider: 'now.gg', url: 'https://now.gg/apps/cognosphere-pte-ltd-/1773/genshin-impact.html' },
      { label: 'Method 3 · GeForce NOW (Free Tier)', provider: 'GFN Free', url: 'https://play.geforcenow.com/mall/' },
    ],
  },
  {
    id: 'rocket-league',
    title: 'Rocket League & Sideswipe',
    category: 'Sandbox & Sports',
    featured: true,
    accent: 'from-blue-600 to-orange-600',
    summary: 'Free-to-play car soccer across GeForce NOW Free Tier, CloudMoon & now.gg.',
    methods: [
      { label: 'Method 1 · GeForce NOW (Free Direct)', provider: 'GFN Free', url: 'https://play.geforcenow.com/games?game-id=100871611' },
      { label: 'Method 2 · CloudMoon (Free Cloud)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.Psyonix.RL2D/' },
      { label: 'Method 3 · now.gg (Free Direct)', provider: 'now.gg', url: 'https://now.gg/apps/psyonix-studios/4656/rocket-league.html' },
      { label: 'Method 4 · ClashBall.io (Free Web)', provider: 'now.gg Web', url: 'https://now.gg/apps/exodragon/52011/clashball-io.html' },
    ],
  },
  {
    id: 'honkai-star-rail',
    title: 'Honkai: Star Rail',
    category: 'Action & RPG',
    featured: true,
    accent: 'from-violet-600 to-cyan-600',
    summary: 'Free space fantasy turn-based RPG on CloudMoon, now.gg, and GeForce NOW Free Tier.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Cloud)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.HoYoverse.hkrpgoversea/' },
      { label: 'Method 2 · now.gg (Free Direct)', provider: 'now.gg', url: 'https://now.gg/apps/cognosphere-pte-ltd/1591/honkai-star-rail.html' },
      { label: 'Method 3 · GeForce NOW (Free Tier)', provider: 'GFN Free', url: 'https://play.geforcenow.com/mall/' },
    ],
  },
  {
    id: 'minecraft-free',
    title: 'Minecraft Classic & Free Editions',
    category: 'Sandbox & Sports',
    featured: true,
    accent: 'from-green-600 to-emerald-800',
    summary: '100% free browser Minecraft Classic, Paper Minecraft, Bloxd.io & UGS offline stash.',
    methods: [
      { label: 'Method 1 · Minecraft Classic (Official)', provider: 'Mojang Free', url: 'https://classic.minecraft.net/' },
      { label: 'Method 2 · Paper Minecraft (now.gg)', provider: 'now.gg', url: 'https://now.gg/apps/griffpatch/51381/paper-minecraft.html' },
      { label: 'Method 3 · CloudMoon Edu (Free)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.mojang.minecraftedu/' },
      { label: 'Method 4 · Bloxd.io (Free Voxel)', provider: 'Bloxd.io', url: 'https://bloxd.io/' },
      { label: 'Method 5 · Minecraft-ish MMO (now.gg)', provider: 'now.gg MMO', url: 'https://now.gg/apps/griffpatch/51537/minecraft-ish-mmo.html' },
    ],
    ugsFallback: {
      label: 'Minecraft 1.8.8 Offline',
      path: 'UGS-Files/clminecraft1-8-8.html',
      name: 'Minecraft 1.8.8',
      category: 'Arcade',
    },
  },
  {
    id: 'apex-legends',
    title: 'Apex Legends',
    category: 'Shooters & BR',
    featured: true,
    accent: 'from-red-600 to-orange-700',
    summary: 'Free-to-play squad battle royale via NVIDIA GeForce NOW Free Tier & free arena FPS.',
    methods: [
      { label: 'Method 1 · GeForce NOW (Steam Free)', provider: 'GFN Steam', url: 'https://play.geforcenow.com/games?game-id=100901811' },
      { label: 'Method 2 · GeForce NOW (EA Free)', provider: 'GFN EA', url: 'https://play.geforcenow.com/games?game-id=100272911' },
      { label: 'Method 3 · Krunker.io (Free Web FPS)', provider: 'Krunker', url: 'https://krunker.io/' },
    ],
  },
  {
    id: 'call-of-duty-free',
    title: 'Call of Duty: Warzone & Mobile',
    category: 'Shooters & BR',
    accent: 'from-slate-700 to-emerald-700',
    summary: 'Free-to-play Battle Royale & Multiplayer via CloudMoon, GFN Free Tier & Deadshot.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Cloud)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.activision.callofduty.shooter/' },
      { label: 'Method 2 · GeForce NOW (Free Tier)', provider: 'GFN Free', url: 'https://play.geforcenow.com/mall/' },
      { label: 'Method 3 · Deadshot.io (Free Browser)', provider: 'Deadshot', url: 'https://deadshot.io/' },
    ],
  },
  {
    id: 'fall-guys',
    title: 'Fall Guys',
    category: 'Arcade & Strategy',
    accent: 'from-pink-500 to-sky-500',
    summary: 'Free-to-play obstacle party royale streamed via CloudMoon, GFN Free & now.gg.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.Mediatonic.FallGuys_client/' },
      { label: 'Method 2 · GeForce NOW (Free Tier)', provider: 'GFN Free', url: 'https://play.geforcenow.com/mall/' },
      { label: 'Method 3 · Brawl Guys (now.gg Free)', provider: 'now.gg', url: 'https://now.gg/apps/tataki-studio/9038/brawl-guys.html' },
    ],
  },
  {
    id: 'stumble-guys',
    title: 'Stumble Guys',
    category: 'Arcade & Strategy',
    accent: 'from-sky-500 to-rose-500',
    summary: 'Free 32-player knockout party royale right in your browser.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.kitkagames.fallbuddies/' },
      { label: 'Method 2 · Obby Lava World (now.gg)', provider: 'now.gg Obby', url: 'https://now.gg/apps/bmh-game/8696/obby-block-world-lava-floor.html' },
      { label: 'Method 3 · CrazyGames (Free Web)', provider: 'CrazyGames', url: 'https://www.crazygames.com/' },
    ],
  },
  {
    id: 'pubg-free',
    title: 'PUBG Battlegrounds & Mobile',
    category: 'Shooters & BR',
    accent: 'from-amber-600 to-stone-800',
    summary: 'Free-to-play battlegrounds streamed via CloudMoon, now.gg & GeForce NOW Free.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.tencent.ig/' },
      { label: 'Method 2 · now.gg (Free Direct)', provider: 'now.gg', url: 'https://now.gg/apps/proxima-beta/2609/pubg-mobile-resistance.html' },
      { label: 'Method 3 · GeForce NOW (Free Tier)', provider: 'GFN Free', url: 'https://play.geforcenow.com/mall/' },
    ],
  },
  {
    id: 'ea-sports-fc-mobile',
    title: 'EA SPORTS FC Mobile',
    category: 'Sandbox & Sports',
    accent: 'from-emerald-600 to-lime-600',
    summary: 'Free football matches & Ultimate Team in browser via CloudMoon, now.gg & Poki.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.ea.gp.fifamobile/' },
      { label: 'Method 2 · now.gg (Free Direct)', provider: 'now.gg', url: 'https://now.gg/apps/electronic-arts/1353/ea-sports-fc-mobile-24-soccer.html' },
      { label: 'Method 3 · Football Brawl (now.gg)', provider: 'now.gg Sports', url: 'https://now.gg/apps/inlogic/51087/football-brawl.html' },
    ],
  },
  {
    id: 'among-us',
    title: 'Among Us',
    category: 'Arcade & Strategy',
    accent: 'from-rose-600 to-indigo-700',
    summary: 'Free mobile/cloud social deduction lobbies via CloudMoon, now.gg & Poki.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.innersloth.spacemafia/' },
      { label: 'Method 2 · now.gg (Free Direct)', provider: 'now.gg', url: 'https://now.gg/apps/innersloth-llc/4047/among-us.html' },
      { label: 'Method 3 · Poki (Free Party Web)', provider: 'Poki', url: 'https://poki.com/' },
    ],
  },
  {
    id: 'zenless-zone-zero',
    title: 'Zenless Zone Zero',
    category: 'Action & RPG',
    accent: 'from-amber-500 to-zinc-800',
    summary: 'Free urban action RPG by HoYoverse playable on CloudMoon & GeForce NOW Free.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.HoYoverse.Nap/' },
      { label: 'Method 2 · GeForce NOW (Free Tier)', provider: 'GFN Free', url: 'https://play.geforcenow.com/mall/' },
      { label: 'Method 3 · now.gg (Free Lobby)', provider: 'now.gg', url: 'https://now.gg/' },
    ],
  },
  {
    id: 'wuthering-waves',
    title: 'Wuthering Waves',
    category: 'Action & RPG',
    accent: 'from-cyan-600 to-slate-800',
    summary: 'Free open-world action RPG across CloudMoon, GeForce NOW Free & now.gg.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.kurogame.wutheringwaves.global/' },
      { label: 'Method 2 · GeForce NOW (Free Tier)', provider: 'GFN Free', url: 'https://play.geforcenow.com/mall/' },
      { label: 'Method 3 · now.gg (Free Lobby)', provider: 'now.gg', url: 'https://now.gg/' },
    ],
  },
  {
    id: 'brawl-stars',
    title: 'Brawl Stars',
    category: 'Shooters & BR',
    accent: 'from-yellow-500 to-indigo-600',
    summary: 'Free 3v3 & Showdown brawls directly in-browser via CloudMoon & now.gg.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.supercell.brawlstars/' },
      { label: 'Method 2 · Brawl Guys (now.gg Free)', provider: 'now.gg Brawl', url: 'https://now.gg/apps/tataki-studio/9038/brawl-guys.html' },
      { label: 'Method 3 · now.gg (Free Lobby)', provider: 'now.gg', url: 'https://now.gg/' },
    ],
  },
  {
    id: 'free-fire',
    title: 'Garena Free Fire',
    category: 'Shooters & BR',
    accent: 'from-orange-600 to-red-700',
    summary: 'Free 50-player survival shooter via CloudMoon, now.gg & browser FPS.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.dts.freefireth/' },
      { label: 'Method 2 · now.gg (Free Direct)', provider: 'now.gg', url: 'https://now.gg/apps/garena-international-i/1398/free-fire.html' },
      { label: 'Method 3 · Rocket Bot Royale (now.gg)', provider: 'now.gg BR', url: 'https://now.gg/apps/winterpixel-games-inc/52099/rocket-bot-royal.html' },
    ],
  },
  {
    id: 'warframe',
    title: 'Warframe',
    category: 'Action & RPG',
    accent: 'from-slate-700 to-cyan-700',
    summary: 'Free co-op sci-fi action shooter across GeForce NOW Free & CloudMoon Mobile.',
    methods: [
      { label: 'Method 1 · GeForce NOW (Epic Free)', provider: 'GFN Epic', url: 'https://play.geforcenow.com/games?game-id=101657411' },
      { label: 'Method 2 · GeForce NOW (Steam Free)', provider: 'GFN Steam', url: 'https://play.geforcenow.com/games?game-id=11285111' },
      { label: 'Method 3 · CloudMoon Mobile (Free)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.digitalextremes.warframemobile/' },
    ],
  },
  {
    id: 'destiny-2',
    title: 'Destiny 2',
    category: 'Shooters & BR',
    accent: 'from-indigo-700 to-sky-700',
    summary: 'Free-to-play sci-fi MMO FPS via GeForce NOW Free Tier & web shooter arenas.',
    methods: [
      { label: 'Method 1 · GeForce NOW (Free Direct)', provider: 'GFN Steam', url: 'https://play.geforcenow.com/games?game-id=100362311' },
      { label: 'Method 2 · GeForce NOW (Free Lobby)', provider: 'GFN Mall', url: 'https://play.geforcenow.com/mall/' },
      { label: 'Method 3 · Deadshot.io (Free Sci-Fi)', provider: 'Deadshot', url: 'https://deadshot.io/' },
    ],
  },
  {
    id: 'marvel-rivals',
    title: 'Marvel Rivals & Overwatch 2',
    category: 'Shooters & BR',
    accent: 'from-indigo-600 to-rose-600',
    summary: 'Free-to-play 6v6 & 5v5 hero shooters via GeForce NOW Free Tier & web FPS.',
    methods: [
      { label: 'Method 1 · GeForce NOW (Free Tier)', provider: 'GFN Free', url: 'https://play.geforcenow.com/mall/' },
      { label: 'Method 2 · Paladins Hero FPS (GFN Free)', provider: 'GFN Paladins', url: 'https://play.geforcenow.com/games?game-id=100821911' },
      { label: 'Method 3 · Krunker.io (Free Hero FPS)', provider: 'Krunker', url: 'https://krunker.io/' },
    ],
  },
  {
    id: 'league-of-legends',
    title: 'League of Legends & Wild Rift',
    category: 'Arcade & Strategy',
    accent: 'from-blue-600 to-amber-600',
    summary: 'Free 5v5 MOBA on GeForce NOW Free Tier & CloudMoon Wild Rift.',
    methods: [
      { label: 'Method 1 · GeForce NOW LoL (Free)', provider: 'GFN LoL', url: 'https://play.geforcenow.com/games?game-id=3883111' },
      { label: 'Method 2 · CloudMoon Wild Rift (Free)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.riotgames.league.wildrift/' },
      { label: 'Method 3 · GeForce NOW Dota 2 (Free)', provider: 'GFN Dota 2', url: 'https://play.geforcenow.com/games?game-id=9029111' },
    ],
  },
  {
    id: 'world-of-tanks-blitz',
    title: 'World of Tanks Blitz',
    category: 'Shooters & BR',
    accent: 'from-stone-700 to-amber-700',
    summary: 'Free 7v7 armored tank combat on GeForce NOW Free, CloudMoon & Smash Karts.',
    methods: [
      { label: 'Method 1 · GeForce NOW (Free Direct)', provider: 'GFN Free', url: 'https://play.geforcenow.com/games?game-id=100131011' },
      { label: 'Method 2 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/net.wargaming.wot.blitz/' },
      { label: 'Method 3 · War Thunder (GFN Free)', provider: 'GFN WarThunder', url: 'https://play.geforcenow.com/games?game-id=100234911' },
    ],
  },
  {
    id: 'trackmania',
    title: 'Trackmania Free Starter',
    category: 'Sandbox & Sports',
    accent: 'from-emerald-500 to-cyan-600',
    summary: 'Free arcade time-trial racing across GeForce NOW Free Tier & Smash Karts.',
    methods: [
      { label: 'Method 1 · GeForce NOW (Epic Free)', provider: 'GFN Epic', url: 'https://play.geforcenow.com/games?game-id=100818311' },
      { label: 'Method 2 · GeForce NOW (Ubisoft Free)', provider: 'GFN Ubisoft', url: 'https://play.geforcenow.com/games?game-id=100817511' },
      { label: 'Method 3 · SmashKarts.io (Free Web)', provider: 'SmashKarts', url: 'https://smashkarts.io/' },
    ],
  },
  {
    id: 'naraka-bladepoint',
    title: 'NARAKA: BLADEPOINT',
    category: 'Shooters & BR',
    accent: 'from-red-700 to-zinc-800',
    summary: 'Free 60-player martial arts melee battle royale via GeForce NOW Free Tier.',
    methods: [
      { label: 'Method 1 · GeForce NOW (Steam Free)', provider: 'GFN Steam', url: 'https://play.geforcenow.com/games?game-id=100922911' },
      { label: 'Method 2 · GeForce NOW (Epic Free)', provider: 'GFN Epic', url: 'https://play.geforcenow.com/games?game-id=101906111' },
      { label: 'Method 3 · Brawlhalla (GFN Free)', provider: 'GFN Brawlhalla', url: 'https://play.geforcenow.com/games?game-id=100005111' },
    ],
  },
  {
    id: 'clash-royale',
    title: 'Clash Royale & Clash of Clans',
    category: 'Arcade & Strategy',
    accent: 'from-blue-600 to-yellow-500',
    summary: 'Free Supercell real-time card & village strategy via CloudMoon & now.gg.',
    methods: [
      { label: 'Method 1 · Clash Royale (CloudMoon)', provider: 'CloudMoon CR', url: 'https://web.cloudmoonapp.com/game/com.supercell.clashroyale/' },
      { label: 'Method 2 · Clash of Clans (CloudMoon)', provider: 'CloudMoon CoC', url: 'https://web.cloudmoonapp.com/game/com.supercell.clashofclans/' },
      { label: 'Method 3 · now.gg (Free Lobby)', provider: 'now.gg', url: 'https://now.gg/' },
    ],
  },
  {
    id: 'geometry-dash-lite',
    title: 'Geometry Dash & SubZero',
    category: 'Arcade & Strategy',
    accent: 'from-lime-500 to-cyan-600',
    summary: 'Free rhythm platforming levels on CloudMoon and now.gg.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Lite)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.robtopx.geometryjumplite/' },
      { label: 'Method 2 · now.gg (RobTop Free)', provider: 'now.gg GD', url: 'https://now.gg/apps/robtop-games/1400/geometry-dash.html' },
      { label: 'Method 3 · now.gg SubZero (Free)', provider: 'now.gg SubZero', url: 'https://now.gg/apps/crystalkeeper7/51526/geometry-dash-subzero.html' },
    ],
  },
  {
    id: 'subway-surfers',
    title: 'Subway Surfers',
    category: 'Arcade & Strategy',
    accent: 'from-yellow-500 to-rose-600',
    summary: 'Free endless runner instantly playable in-browser on CloudMoon, now.gg & Poki.',
    methods: [
      { label: 'Method 1 · CloudMoon (Free Direct)', provider: 'CloudMoon', url: 'https://web.cloudmoonapp.com/game/com.kiloo.subwaysurf/' },
      { label: 'Method 2 · Poki (Free Instant Web)', provider: 'Poki', url: 'https://poki.com/' },
      { label: 'Method 3 · Subway Jumper (now.gg)', provider: 'now.gg', url: 'https://now.gg/apps/monstera/51580/subway-jumper.html' },
    ],
  },
  {
    id: 'granny-melon',
    title: 'Granny & Melon Sandbox',
    category: 'Sandbox & Sports',
    accent: 'from-emerald-700 to-stone-900',
    summary: 'Free survival horror & physics sandbox games streamed on CloudMoon & now.gg.',
    methods: [
      { label: 'Method 1 · Granny (CloudMoon Free)', provider: 'CloudMoon Granny', url: 'https://web.cloudmoonapp.com/game/com.dvloper.granny/' },
      { label: 'Method 2 · Granny (now.gg Free)', provider: 'now.gg Granny', url: 'https://now.gg/apps/dvloper/4807/granny.html' },
      { label: 'Method 3 · Melon Playground (CloudMoon)', provider: 'CloudMoon Melon', url: 'https://web.cloudmoonapp.com/game/com.studio27.MelonPlayground/' },
      { label: 'Method 4 · Melon Sandbox (now.gg)', provider: 'now.gg Melon', url: 'https://now.gg/apps/playducky/7199/melon-sandbox.html' },
    ],
  },
  {
    id: 'path-of-exile',
    title: 'Path of Exile',
    category: 'Action & RPG',
    accent: 'from-amber-700 to-red-900',
    summary: 'Free dark-fantasy action RPG playable on GeForce NOW Free Tier.',
    methods: [
      { label: 'Method 1 · GeForce NOW (Steam Free)', provider: 'GFN Steam', url: 'https://play.geforcenow.com/games?game-id=100366111' },
      { label: 'Method 2 · GeForce NOW (Epic Free)', provider: 'GFN Epic', url: 'https://play.geforcenow.com/games?game-id=100936011' },
      { label: 'Method 3 · GeForce NOW (Free Lobby)', provider: 'GFN Mall', url: 'https://play.geforcenow.com/mall/' },
    ],
  },
  {
    id: 'hearthstone-master-duel',
    title: 'Hearthstone & Yu-Gi-Oh! Master Duel',
    category: 'Arcade & Strategy',
    accent: 'from-amber-500 to-indigo-700',
    summary: 'Free competitive digital card battles on CloudMoon & now.gg.',
    methods: [
      { label: 'Method 1 · Hearthstone (CloudMoon Free)', provider: 'CloudMoon HS', url: 'https://web.cloudmoonapp.com/game/com.blizzard.wtcg.hearthstone/' },
      { label: 'Method 2 · Master Duel (CloudMoon Free)', provider: 'CloudMoon YGO', url: 'https://web.cloudmoonapp.com/game/jp.konami.masterduel/' },
      { label: 'Method 3 · CrazyGames Card Arena', provider: 'CrazyGames', url: 'https://www.crazygames.com/' },
    ],
  },
];

const UGS_COVER_PALETTES = [
  'from-emerald-500 via-teal-600 to-cyan-700',
  'from-indigo-500 via-violet-600 to-purple-700',
  'from-rose-500 via-pink-600 to-fuchsia-700',
  'from-amber-500 via-orange-600 to-red-600',
  'from-sky-500 via-blue-600 to-indigo-700',
  'from-lime-500 via-emerald-600 to-teal-700',
];

function hashUgsTitle(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const UgsGameCover: React.FC<{ name: string; category: string; thumbnail?: string }> = ({
  name,
  category,
  thumbnail,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const hash = hashUgsTitle(name);
  const grad = UGS_COVER_PALETTES[hash % UGS_COVER_PALETTES.length];
  const lower = name.toLowerCase();
  const initials = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'UG';

  const IconComp =
    lower.includes('drift') || lower.includes('car') || lower.includes('moto') || lower.includes('slope') || category === 'Racing & Run'
      ? Car
      : lower.includes('1v1') || lower.includes('gun') || lower.includes('shot') || lower.includes('strike') || category === 'Action'
      ? Crosshair
      : lower.includes('bowl') || lower.includes('soccer') || lower.includes('basket') || category === 'Sports'
      ? Trophy
      : category === 'Puzzle'
      ? Puzzle
      : category === 'Retro'
      ? Zap
      : Gamepad2;

  useEffect(() => {
    setImgFailed(false);
  }, [thumbnail]);

  const resolvedImgSrc = thumbnail
    ? thumbnail.startsWith('data:') || thumbnail.startsWith('/')
      ? thumbnail
      : `/api/asset?url=${encodeURIComponent(thumbnail)}`
    : null;

  const hasValidImage = Boolean(resolvedImgSrc && !imgFailed);

  return (
    <div className={`relative w-full h-24 rounded-lg bg-gradient-to-br ${grad} flex flex-col justify-between overflow-hidden shadow-inner`}>
      {hasValidImage && resolvedImgSrc && (
        <img
          src={resolvedImgSrc}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth < 16 || e.currentTarget.naturalHeight < 16) {
              setImgFailed(true);
            }
          }}
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      )}
      {hasValidImage ? (
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/10" />
      ) : (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(255,255,255,0.22),transparent_55%)]" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/10" />
        </>
      )}
      <div className="relative z-10 p-2.5 flex flex-col justify-between h-full">
        {!hasValidImage && (
          <div className="absolute -right-2 -bottom-2 opacity-20">
            <IconComp className="w-16 h-16 text-white" />
          </div>
        )}
        <div className="flex items-center justify-between gap-1">
          <span className="px-1.5 py-0.5 rounded bg-black/50 text-[9px] font-bold uppercase tracking-wider text-white/95 backdrop-blur-sm truncate">
            {category}
          </span>
          {!hasValidImage && (
            <span className="w-6 h-6 rounded-md bg-black/30 backdrop-blur-sm flex items-center justify-center shrink-0">
              <IconComp className="w-3.5 h-3.5 text-white/95" />
            </span>
          )}
        </div>
        {!hasValidImage && (
          <div className="flex items-end justify-between gap-2">
            <span className="text-lg font-black tracking-tight text-white drop-shadow font-mono leading-none">
              {initials}
            </span>
            <span className="text-[10px] font-semibold text-white/85 truncate max-w-[110px]">
              {name}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

export const GamesView: React.FC<GamesViewProps> = ({
  onLaunchWebGame,
  initialHighScores,
  onSyncHighScores,
  hasMusicBar,
}) => {
  const [sectionTab, setSectionTab] = useState<'ugs' | 'arcade' | 'cloud'>('ugs');
  const [activeGame, setActiveGame] = useState<GameId>('2048');
  const [highScores, setHighScores] = useState<Record<string, number>>(() => {
    try {
      const local = JSON.parse(localStorage.getItem('eclipse_game_scores') || '{}');
      return { ...local, ...(initialHighScores || {}) };
    } catch {
      return initialHighScores || {};
    }
  });
  const [webGameUrl, setWebGameUrl] = useState('');
  const [cloudQuery, setCloudQuery] = useState('');
  const [cloudCategory, setCloudCategory] = useState<CloudCategory>('All');
  const [activeCloudSession, setActiveCloudSession] = useState<{
    game: CloudGameItem;
    methodIndex: number;
    currentUrl?: string;
  } | null>(null);
  const [cloudProxyNode, setCloudProxyNode] = useState<ProxyNodeId>('auto');
  const [cloudFrameNonce, setCloudFrameNonce] = useState(0);
  const cloudFrameRef = useRef<HTMLIFrameElement>(null);

  // UGS-Files Vault State
  const [ugsGames, setUgsGames] = useState<UgsGameItem[]>([]);
  const [ugsTotal, setUgsTotal] = useState(0);
  const [ugsMatched, setUgsMatched] = useState(0);
  const [ugsQuery, setUgsQuery] = useState('');
  const [ugsCategory, setUgsCategory] = useState('All');
  const [ugsSort, setUgsSort] = useState<'popular' | 'az' | 'za'>('popular');
  const [ugsLimit, setUgsLimit] = useState(96);
  const [ugsLoading, setUgsLoading] = useState(true);
  const [activeUgsGame, setActiveUgsGame] = useState<UgsGameItem | null>(null);
  const [showSinglefile, setShowSinglefile] = useState(false);
  const [useProxyAssets, setUseProxyAssets] = useState(false);
  const [pendingBlobLink, setPendingBlobLink] = useState<{ name: string; url: string } | null>(null);
  const [downloadingPath, setDownloadingPath] = useState<string | null>(null);
  const [downloadMsg, setDownloadMsg] = useState('');
  const [ugsIcons, setUgsIcons] = useState<Record<string, string>>({});
  const [showBackToTop, setShowBackToTop] = useState(false);
  const fetchedIconIdsRef = useRef<Set<string>>(new Set());
  const ugsFrameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!cloudFrameRef.current?.contentWindow || ev.source !== cloudFrameRef.current.contentWindow) return;
      if (
        ev.data &&
        ev.data.type === 'ECLIPSE_PROXY_NAV' &&
        typeof ev.data.url === 'string' &&
        /^https?:\/\//i.test(ev.data.url.trim())
      ) {
        const nextUrl = ev.data.url.trim();
        setActiveCloudSession((prev) => (prev ? { ...prev, currentUrl: nextUrl } : prev));
        return;
      }
      if (ev.data && ev.data.type === 'ECLIPSE_PROXY_ERROR_ACTION') {
        const action = String(ev.data.action || '');
        if (action === 'retry') {
          setCloudFrameNonce((n) => n + 1);
        } else if (action === 'switch-node') {
          const order: ProxyNodeId[] = ['auto', 'us-east', 'us-west', 'eu-central'];
          setCloudProxyNode((prev) => order[(order.indexOf(prev) + 1) % order.length]);
          setCloudFrameNonce((n) => n + 1);
        } else if (action === 'new-tab' && typeof ev.data.url === 'string') {
          onLaunchWebGame(ev.data.url, activeCloudSession?.game.title);
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [activeCloudSession?.game.title, onLaunchWebGame]);

  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 300);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleDownloadUgsGame = async (game: UgsGameItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (downloadingPath) return;
    setDownloadingPath(game.path);
    setDownloadMsg('');
    try {
      const resp = await fetch(`/api/games/ugs/download?path=${encodeURIComponent(game.path)}`);
      if (!resp.ok) throw new Error('Download failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = game.name.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '') || 'ugs-game';
      a.href = url;
      a.download = `${safeName}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setDownloadMsg(`Downloaded ${game.name}.html`);
      setTimeout(() => setDownloadMsg(''), 3000);
    } catch {
      setDownloadMsg('Could not download this game file right now.');
    } finally {
      setDownloadingPath(null);
    }
  };

  const openUgsBlank = (game: UgsGameItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const playUrl = `${window.location.origin}/api/games/ugs/play?path=${encodeURIComponent(game.path)}${useProxyAssets ? '&proxy=1' : ''}`;
    try {
      const win = window.open('about:blank', '_blank');
      if (!win) {
        setDownloadMsg('Pop-up blocked by preview frame — launched inside Eclipze theater instead.');
        setActiveUgsGame(game);
        setTimeout(() => setDownloadMsg(''), 3500);
        return;
      }
      const safeTitle = game.name.replace(/[<>&"]/g, '');
      win.document.open();
      win.document.write(
        `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${safeTitle}</title><style>html,body,iframe{margin:0;padding:0;width:100%;height:100dvh;border:0;background:#000;overflow:hidden}</style></head><body><iframe src="${playUrl}" allowfullscreen allow="autoplay; fullscreen; gamepad; clipboard-read; clipboard-write"></iframe></body></html>`
      );
      win.document.close();
    } catch {
      setDownloadMsg('Unable to open external about:blank tab in this frame — launching built-in instead.');
      setActiveUgsGame(game);
    }
  };

  const openUgsBlob = (game: UgsGameItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const playUrl = `${window.location.origin}/api/games/ugs/play?path=${encodeURIComponent(game.path)}${useProxyAssets ? '&proxy=1' : ''}`;
    const safeTitle = game.name.replace(/[<>&"]/g, '');
    const blobHtml = `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${safeTitle}</title><style>html,body,iframe{margin:0;padding:0;width:100%;height:100dvh;border:0;background:#000;overflow:hidden}</style></head><body><iframe src="${playUrl}" allowfullscreen allow="autoplay; fullscreen; gamepad; clipboard-read; clipboard-write"></iframe></body></html>`;
    try {
      const blob = new Blob([blobHtml], { type: 'text/html' });
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank');
      if (!win) {
        setPendingBlobLink({ name: game.name, url: blobUrl });
        setDownloadMsg(`Popup blocked — click the blob: link below to open ${game.name}!`);
      } else {
        setPendingBlobLink({ name: game.name, url: blobUrl });
        setDownloadMsg(`Opened ${game.name} in blob: tab!`);
        setTimeout(() => setDownloadMsg(''), 3500);
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch {
      setDownloadMsg('Could not create blob: tab — launching inside Eclipze theater instead.');
      setActiveUgsGame(game);
    }
  };

  useEffect(() => {
    if (initialHighScores && Object.keys(initialHighScores).length > 0) {
      setHighScores((prev) => ({ ...prev, ...initialHighScores }));
    }
  }, [initialHighScores]);

  useEffect(() => {
    let cancelled = false;
    setUgsLoading(true);
    fetch(
      `/api/games/ugs?q=${encodeURIComponent(ugsQuery)}&category=${encodeURIComponent(ugsCategory)}&limit=${ugsLimit}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) {
          setUgsGames(d.games || []);
          setUgsTotal(d.total || 0);
          setUgsMatched(d.matched || 0);
        }
      })
      .catch(() => {
        if (!cancelled) setUgsGames([]);
      })
      .finally(() => {
        if (!cancelled) setUgsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ugsQuery, ugsCategory, ugsLimit]);

  useEffect(() => {
    let cancelled = false;
    const drainIcons = async () => {
      const missingAll = ugsGames.filter((g) => !g.thumbnail && !fetchedIconIdsRef.current.has(g.id));
      for (let i = 0; i < missingAll.length; i += 36) {
        if (cancelled) return;
        const batch = missingAll.slice(i, i + 36);
        batch.forEach((g) => fetchedIconIdsRef.current.add(g.id));
        try {
          const r = await fetch('/api/games/ugs/icons-batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              items: batch.map((g) => ({ id: g.id, name: g.name, category: g.category })),
            }),
          });
          if (!r.ok || cancelled) continue;
          const d = await r.json();
          if (!cancelled && d?.icons && typeof d.icons === 'object') {
            setUgsIcons((prev) => {
              const next = { ...prev };
              for (const [k, v] of Object.entries(d.icons as Record<string, string | null>)) {
                if (typeof v === 'string' && v) next[k] = v;
              }
              return next;
            });
          }
        } catch {}
      }
    };
    if (ugsGames.length > 0) drainIcons();
    return () => {
      cancelled = true;
    };
  }, [ugsGames]);

  const recordScore = useCallback(
    (game: GameId, score: number) => {
      setHighScores((prev) => {
        if ((prev[game] || 0) >= score) return prev;
        const next = { ...prev, [game]: score };
        localStorage.setItem('eclipse_game_scores', JSON.stringify(next));
        onSyncHighScores?.(next);
        return next;
      });
    },
    [onSyncHighScores]
  );

  return (
    <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Gamepad2 className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Ultimate Game Stash</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {ugsTotal > 0 ? `${ugsTotal.toLocaleString()} UGS-Files games` : '2,932+ UGS-Files games'} · about:blank &amp; blob:// stealth launch · 10 offline arcade classics · {CLOUD_GAMES_CATALOG.length} Free Cloud games
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-white/[0.05] self-start md:self-auto">
          <button
            onClick={() => setSectionTab('ugs')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              sectionTab === 'ugs'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            UGS Vault ({ugsTotal > 0 ? ugsTotal.toLocaleString() : '2,900+'})
          </button>
          <button
            onClick={() => setSectionTab('arcade')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              sectionTab === 'arcade'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Built-in Arcade (10)
          </button>
          <button
            onClick={() => setSectionTab('cloud')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              sectionTab === 'cloud'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Cloud className="w-3.5 h-3.5" />
            Cloud
          </button>
        </div>
      </div>

      {/* TAB 1: UGS-FILES VAULT (~2,932 GAMES) */}
      {sectionTab === 'ugs' && (
        <div className="space-y-5">
          {showSinglefile ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={() => setShowSinglefile(false)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to UGS Vault Cards
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">clSINGLEFILE.html — UGS Files</span>
                  <a
                    href="/api/games/ugs/download-stash"
                    download="clSINGLEFILE.html"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download clSINGLEFILE.html
                  </a>
                </div>
              </div>
              <div className="w-full h-[78vh] rounded-2xl overflow-hidden bg-[#2e3244] border border-slate-200 dark:border-white/10">
                <iframe
                  src="/api/games/ugs/singlefile"
                  title="UGS Singlefile Portal"
                  className="w-full h-full border-0"
                  allow="fullscreen; autoplay; gamepad"
                  allowFullScreen
                />
              </div>
            </div>
          ) : activeUgsGame ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={() => setActiveUgsGame(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to All {ugsTotal.toLocaleString()} UGS Games
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">{activeUgsGame.name}</span>
                  <button
                    onClick={() => setUseProxyAssets((p) => !p)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      useProxyAssets
                        ? 'bg-cyan-600 text-white'
                        : 'bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white'
                    }`}
                    title="Route game CDN assets through Eclipze proxy if blocked by network"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    {useProxyAssets ? 'Proxy Assets: ON' : 'Proxy Assets: Auto'}
                  </button>
                  <button
                    onClick={() => openUgsBlank(activeUgsGame)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white text-xs font-semibold hover:bg-indigo-600 hover:text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    about:blank
                  </button>
                  <button
                    onClick={() => openUgsBlob(activeUgsGame)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white text-xs font-semibold hover:bg-violet-600 hover:text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    blob://
                  </button>
                  <button
                    onClick={() => handleDownloadUgsGame(activeUgsGame)}
                    disabled={downloadingPath === activeUgsGame.path}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white text-xs font-semibold hover:bg-slate-200 dark:hover:bg-white/15 disabled:opacity-50"
                  >
                    {downloadingPath === activeUgsGame.path ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    Download .html
                  </button>
                  <button
                    onClick={() => ugsFrameRef.current?.requestFullscreen?.().catch(() => {})}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Fullscreen
                  </button>
                </div>
              </div>
              {downloadMsg && (
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-emerald-500">
                  <span>{downloadMsg}</span>
                  {pendingBlobLink && (
                    <a
                      href={pendingBlobLink.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-violet-600 text-white font-semibold hover:bg-violet-500"
                    >
                      Open {pendingBlobLink.name} (blob:) ↗
                    </a>
                  )}
                </div>
              )}
              <div className="w-full h-[76vh] rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-white/10">
                <iframe
                  ref={ugsFrameRef}
                  key={`${activeUgsGame.path}:${useProxyAssets ? 'proxy' : 'direct'}`}
                  src={`/api/games/ugs/play?path=${encodeURIComponent(activeUgsGame.path)}${useProxyAssets ? '&proxy=1' : ''}`}
                  title={activeUgsGame.name}
                  className="w-full h-full border-0"
                  allow="fullscreen; autoplay; gamepad"
                  allowFullScreen
                />
              </div>
            </div>
          ) : (
            <>
              {/* Sticky Search & Category Filter Bar — always visible while scrolling */}
              <div className="sticky top-[var(--eclipse-topbar-h,52px)] z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-slate-50/95 dark:bg-[#080712]/95 backdrop-blur-md border-b border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 focus-within:border-emerald-500 max-w-md w-full shadow-xs">
                    <Search className="w-4 h-4 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      value={ugsQuery}
                      onChange={(e) => {
                        setUgsQuery(e.target.value);
                        setUgsLimit(96);
                      }}
                      placeholder="Search 2,800+ UGS games (e.g. 1v1, slope, mario, retro bowl)..."
                      className="flex-1 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={ugsSort}
                      onChange={(e) => setUgsSort(e.target.value as 'popular' | 'az' | 'za')}
                      aria-label="Sort UGS games"
                      className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <option value="popular">Sort: Popular</option>
                      <option value="az">Sort: A–Z</option>
                      <option value="za">Sort: Z–A</option>
                    </select>
                    {(ugsQuery.trim() !== '' || ugsCategory !== 'All' || ugsSort !== 'popular') && (
                      <button
                        type="button"
                        onClick={() => {
                          setUgsQuery('');
                          setUgsCategory('All');
                          setUgsSort('popular');
                          setUgsLimit(96);
                        }}
                        className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-emerald-500"
                      >
                        Reset
                      </button>
                    )}
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      Showing {ugsGames.length} of {ugsMatched.toLocaleString()} matching games
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowSinglefile(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap"
                      title="Open the authentic UGS clSINGLEFILE.html portal"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Open UGS Singlefile
                    </button>
                    <a
                      href="/api/games/ugs/download-stash"
                      download="clSINGLEFILE.html"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold whitespace-nowrap"
                      title="Download the real Ultimate Game Stash clSINGLEFILE.html"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download clSINGLEFILE.html
                    </a>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  {UGS_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        setUgsCategory(cat);
                        setUgsLimit(96);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        ugsCategory === cat
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {ugsLoading && ugsGames.length === 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  {Array.from({ length: 18 }).map((_, i) => (
                    <div key={i} className="h-20 rounded-xl bg-slate-200 dark:bg-white/5" />
                  ))}
                </div>
              ) : ugsGames.length === 0 ? (
                <div className="p-10 text-center rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08]">
                  <p className="text-sm text-slate-500 dark:text-slate-400">No UGS games matched &ldquo;{ugsQuery}&rdquo;.</p>
                </div>
              ) : (
                <>
                  {downloadMsg && (
                    <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-medium text-emerald-500 flex flex-wrap items-center gap-3">
                      <span>{downloadMsg}</span>
                      {pendingBlobLink && (
                        <a
                          href={pendingBlobLink.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-violet-600 text-white font-semibold hover:bg-violet-500"
                        >
                          Open {pendingBlobLink.name} (blob:) ↗
                        </a>
                      )}
                    </div>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                    {(ugsCategory === 'All' || ugsQuery.toLowerCase().includes('roblox')) && (
                      <div className="group rounded-xl bg-gradient-to-br from-slate-900 via-[#171923] to-[#0b0d14] border-2 border-rose-500/70 hover:border-rose-400 transition-all p-2.5 flex flex-col justify-between gap-2.5 shadow-lg shadow-rose-950/30">
                        <button
                          type="button"
                          onClick={() => onLaunchWebGame('https://www.roblox.com/', 'Roblox')}
                          className="text-left space-y-2 focus:outline-none"
                        >
                          <div className="relative aspect-[4/3] w-full rounded-lg bg-gradient-to-br from-slate-800 via-zinc-900 to-black flex flex-col items-center justify-center overflow-hidden border border-white/10">
                            <div className="w-10 h-10 rounded-lg border-[5px] border-white rotate-[14deg] flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                              <div className="w-2.5 h-2.5 bg-white" />
                            </div>
                            <span className="mt-2 px-1.5 py-0.5 rounded bg-rose-500/90 text-[9px] font-extrabold tracking-wider text-white uppercase">
                              Direct Web
                            </span>
                          </div>
                          <div className="text-xs font-bold text-white line-clamp-2 group-hover:text-rose-400 leading-snug">
                            Roblox (Direct Site)
                          </div>
                        </button>
                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/10">
                          <button
                            type="button"
                            onClick={() => onLaunchWebGame('https://www.roblox.com/', 'Roblox')}
                            className="inline-flex items-center justify-center gap-1 flex-1 px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold"
                          >
                            <Play className="w-2.5 h-2.5 fill-current" />
                            Open Roblox
                          </button>
                        </div>
                      </div>
                    )}
                    {[...ugsGames]
                      .sort((a, b) => {
                        if (ugsSort === 'az') return a.name.localeCompare(b.name);
                        if (ugsSort === 'za') return b.name.localeCompare(a.name);
                        return 0;
                      })
                      .map((g) => (
                      <div
                        key={g.id}
                        className="group rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] hover:border-emerald-500/60 transition-colors p-2.5 flex flex-col justify-between gap-2.5"
                      >
                        <button
                          onClick={() => setActiveUgsGame(g)}
                          className="text-left space-y-2 focus:outline-none"
                        >
                          <UgsGameCover name={g.name} category={g.category} thumbnail={g.thumbnail || ugsIcons[g.id]} />
                          <div className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 group-hover:text-emerald-500 leading-snug">
                            {g.name}
                          </div>
                        </button>
                        <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                          <button
                            onClick={() => setActiveUgsGame(g)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold"
                          >
                            <Play className="w-2.5 h-2.5 fill-current" />
                            Play
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={(e) => openUgsBlank(g, e)}
                              className="px-1.5 py-1 rounded-md bg-slate-100 dark:bg-white/[0.06] hover:bg-indigo-600 hover:text-white text-slate-600 dark:text-slate-300 text-[9px] font-bold"
                              title="Open in about:blank tab"
                            >
                              blank
                            </button>
                            <button
                              onClick={(e) => openUgsBlob(g, e)}
                              className="px-1.5 py-1 rounded-md bg-slate-100 dark:bg-white/[0.06] hover:bg-violet-600 hover:text-white text-slate-600 dark:text-slate-300 text-[9px] font-bold"
                              title="Open in blob:// tab"
                            >
                              blob
                            </button>
                            <button
                              onClick={(e) => handleDownloadUgsGame(g, e)}
                              disabled={downloadingPath === g.path}
                              className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-md bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 text-[10px] font-semibold"
                              title={`Download ${g.name} offline HTML`}
                            >
                              {downloadingPath === g.path ? (
                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                              ) : (
                                <Download className="w-2.5 h-2.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {ugsGames.length < ugsMatched && (
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      <button
                        onClick={() => setUgsLimit((l) => l + 160)}
                        className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                      >
                        Load More Games ({ugsMatched - ugsGames.length} remaining)
                      </button>
                      <button
                        onClick={() => setUgsLimit(Math.max(3500, ugsMatched))}
                        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                      >
                        Load All {ugsMatched.toLocaleString()} Games
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 2: 10 BUILT-IN OFFLINE HTML5 GAMES */}
      {sectionTab === 'arcade' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
              <Trophy className="w-4 h-4 text-amber-500" />
              Best ({GAMES_LIST.find((g) => g.id === activeGame)?.name}): {highScores[activeGame] || 0}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {GAMES_LIST.map((g) => (
              <button
                key={g.id}
                onClick={() => setActiveGame(g.id)}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  activeGame === g.id
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-white dark:bg-[#11111b] border-slate-200 dark:border-white/[0.08] text-slate-800 dark:text-slate-200 hover:border-emerald-500/50'
                }`}
              >
                <div className="text-xs font-semibold truncate">{g.name}</div>
                <div className={`text-[11px] mt-0.5 ${activeGame === g.id ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'}`}>
                  {g.genre} · Best {highScores[g.id] || 0}
                </div>
              </button>
            ))}
          </div>

          <div className="p-6 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] flex flex-col items-center">
            {activeGame === '2048' && <Game2048 onScore={(s) => recordScore('2048', s)} />}
            {activeGame === 'snake' && <GameSnake onScore={(s) => recordScore('snake', s)} />}
            {activeGame === 'tetris' && <GameTetris onScore={(s) => recordScore('tetris', s)} />}
            {activeGame === 'minesweeper' && <GameMinesweeper onScore={(s) => recordScore('minesweeper', s)} />}
            {activeGame === 'breakout' && <GameBreakout onScore={(s) => recordScore('breakout', s)} />}
            {activeGame === 'flappy' && <GameFlappy onScore={(s) => recordScore('flappy', s)} />}
            {activeGame === 'tictactoe' && <GameTicTacToe onScore={(s) => recordScore('tictactoe', s)} />}
            {activeGame === 'memory' && <GameMemory onScore={(s) => recordScore('memory', s)} />}
            {activeGame === 'aim' && <GameAimTrainer onScore={(s) => recordScore('aim', s)} />}
            {activeGame === 'typing' && <GameTypingTest onScore={(s) => recordScore('typing', s)} />}
          </div>
        </div>
      )}

      {/* TAB 3: CLOUD GAMING CATALOG & EMBEDDED PROXIED THEATER */}
      {sectionTab === 'cloud' && (() => {
        if (activeCloudSession) {
          const activeMethod =
            activeCloudSession.game.methods[activeCloudSession.methodIndex] || activeCloudSession.game.methods[0];
          const targetUrl = activeCloudSession.currentUrl || activeMethod.url;
          const proxiedCloudSrc = `${buildProxyRequestUrl(targetUrl, 'uv-proxy', {
            adblock: true,
            noJs: false,
            userAgent: 'chrome',
            node: cloudProxyNode,
          })}&_r=${cloudFrameNonce}`;

          return (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setActiveCloudSession(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-500 hover:underline whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to All {CLOUD_GAMES_CATALOG.length} Free Cloud Games
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {activeCloudSession.game.title}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Proxied
                  </span>

                  {activeCloudSession.game.methods.length > 1 && (
                    <select
                      value={activeCloudSession.methodIndex}
                      onChange={(e) => {
                        const idx = Number(e.target.value);
                        setActiveCloudSession((prev) =>
                          prev ? { ...prev, methodIndex: idx, currentUrl: undefined } : prev
                        );
                        setCloudFrameNonce((n) => n + 1);
                      }}
                      className="text-xs font-medium bg-white dark:bg-[#11111b] text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-white/10 rounded-lg px-2.5 py-1.5 focus:outline-none"
                      aria-label="Cloud method selector"
                    >
                      {activeCloudSession.game.methods.map((m, idx) => (
                        <option key={`${m.provider}-${idx}`} value={idx}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="inline-flex items-center gap-1 bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 rounded-lg px-2 py-1.5">
                    <Server className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <select
                      value={cloudProxyNode}
                      onChange={(e) => {
                        setCloudProxyNode(e.target.value as ProxyNodeId);
                        setCloudFrameNonce((n) => n + 1);
                      }}
                      className="text-xs font-medium bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none"
                      aria-label="Cloud proxy node"
                    >
                      <option value="auto" className="bg-white dark:bg-slate-900">Auto Node</option>
                      <option value="us-east" className="bg-white dark:bg-slate-900">US East</option>
                      <option value="us-west" className="bg-white dark:bg-slate-900">US West</option>
                      <option value="eu-central" className="bg-white dark:bg-slate-900">EU Central</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setCloudFrameNonce((n) => n + 1)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white text-xs font-semibold hover:bg-slate-200 dark:hover:bg-white/15 whitespace-nowrap shrink-0"
                    title="Reload proxied cloud session"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Reload
                  </button>

                  {activeCloudSession.game.ugsFallback && (
                    <button
                      type="button"
                      onClick={() => {
                        const fb = activeCloudSession.game.ugsFallback!;
                        setActiveCloudSession(null);
                        setSectionTab('ugs');
                        setActiveUgsGame({
                          id: fb.path,
                          name: fb.name,
                          path: fb.path,
                          category: fb.category,
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600 hover:text-white text-emerald-600 dark:text-emerald-400 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      {activeCloudSession.game.ugsFallback.label}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onLaunchWebGame(targetUrl, `${activeCloudSession.game.title} · ${activeMethod.provider}`)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white text-xs font-semibold hover:bg-indigo-600 hover:text-white whitespace-nowrap shrink-0"
                    title="Open in full Proxy Browser tab"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    Browser Tab
                  </button>

                  <a
                    href={targetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white text-xs font-semibold hover:bg-slate-200 dark:hover:bg-white/15 whitespace-nowrap shrink-0"
                    title="Open direct provider tab (outside proxy)"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  <button
                    type="button"
                    onClick={() => cloudFrameRef.current?.requestFullscreen?.().catch(() => {})}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Fullscreen
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span className="truncate">
                  {activeMethod.provider} · {targetUrl}
                </span>
                <span className="shrink-0 text-slate-400">
                  Switch method above if a cloud queue or login asks for another mirror
                </span>
              </div>

              <div className="w-full h-[76vh] rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-white/10">
                <iframe
                  ref={cloudFrameRef}
                  key={`${activeCloudSession.game.id}:${activeCloudSession.methodIndex}:${targetUrl}:${cloudProxyNode}:${cloudFrameNonce}`}
                  src={proxiedCloudSrc}
                  title={`${activeCloudSession.game.title} (${activeMethod.provider})`}
                  className="w-full h-full border-0 bg-white"
                  allow="fullscreen; autoplay; gamepad; pointer-lock; clipboard-read; clipboard-write; encrypted-media; microphone"
                  allowFullScreen
                  sandbox="allow-scripts allow-forms allow-same-origin allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads allow-orientation-lock allow-presentation"
                />
              </div>
            </div>
          );
        }

        const needle = cloudQuery.trim().toLowerCase();
        const filteredCloud = CLOUD_GAMES_CATALOG.filter((g) => {
          if (cloudCategory === 'Featured' && !g.featured) return false;
          if (cloudCategory !== 'All' && cloudCategory !== 'Featured' && g.category !== cloudCategory) return false;
          if (!needle) return true;
          return (
            g.title.toLowerCase().includes(needle) ||
            g.summary.toLowerCase().includes(needle) ||
            g.category.toLowerCase().includes(needle) ||
            g.methods.some((m) => m.label.toLowerCase().includes(needle) || m.provider.toLowerCase().includes(needle))
          );
        });

        return (
          <div className="space-y-5">
            {/* Search & Category Filter Header */}
            <div className="sticky top-[var(--eclipse-topbar-h,52px)] z-20 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 bg-slate-50/95 dark:bg-[#080712]/95 backdrop-blur-md border-b border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/10 focus-within:border-indigo-500 max-w-lg w-full shadow-xs">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={cloudQuery}
                    onChange={(e) => setCloudQuery(e.target.value)}
                    placeholder="Search free cloud games (Fortnite, Roblox, Genshin, Rocket League, Minecraft, Apex...)"
                    className="flex-1 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none min-w-0"
                  />
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                  {filteredCloud.length} of {CLOUD_GAMES_CATALOG.length} free cloud titles · Embedded Proxied Play
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {CLOUD_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCloudCategory(cat)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      cloudCategory === cat
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredCloud.length === 0 ? (
              <div className="p-10 text-center rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08]">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No cloud games matched &ldquo;{cloudQuery}&rdquo;. Try another title or launch a custom URL below.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredCloud.map((game) => (
                  <div
                    key={game.id}
                    className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`px-2.5 py-1 rounded-lg bg-gradient-to-r ${game.accent} text-white text-[11px] font-semibold whitespace-nowrap`}>
                          {game.category}
                        </span>
                        <div className="flex items-center gap-2">
                          {game.ugsFallback && (
                            <button
                              type="button"
                              onClick={() => {
                                setSectionTab('ugs');
                                setActiveUgsGame({
                                  id: game.ugsFallback!.path,
                                  name: game.ugsFallback!.name,
                                  path: game.ugsFallback!.path,
                                  category: game.ugsFallback!.category,
                                });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600 hover:text-white text-emerald-500 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0"
                            >
                              {game.ugsFallback.label}
                            </button>
                          )}
                          <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                            {game.methods.length} methods
                          </span>
                        </div>
                      </div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">{game.title}</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{game.summary}</p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {game.methods.map((method, idx) => (
                        <div
                          key={`${game.id}-${method.provider}-${idx}`}
                          className="flex items-stretch rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03]"
                        >
                          <button
                            type="button"
                            onClick={() => setActiveCloudSession({ game, methodIndex: idx })}
                            className={`flex-1 flex items-center gap-2 px-3 py-2 text-left text-xs font-semibold transition-colors min-w-0 ${
                              idx === 0
                                ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                                : 'text-slate-800 dark:text-slate-200 hover:bg-indigo-600/15 dark:hover:bg-indigo-500/20'
                            }`}
                            title={`Play ${game.title} embedded & proxied via ${method.provider}`}
                          >
                            <Play className="w-3 h-3 fill-current shrink-0" />
                            <span className="truncate">{method.label}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onLaunchWebGame(method.url, `${game.title} · ${method.provider}`)}
                            className={`px-2.5 flex items-center justify-center border-l transition-colors shrink-0 ${
                              idx === 0
                                ? 'bg-indigo-700 hover:bg-indigo-600 border-indigo-500/40 text-white'
                                : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:text-indigo-500 hover:bg-slate-100 dark:hover:bg-white/10'
                            }`}
                            title={`Open ${method.provider} in Proxy Browser tab`}
                            aria-label={`Open ${game.title} on ${method.provider} in Proxy Browser tab`}
                          >
                            <Globe className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="p-5 rounded-2xl bg-white dark:bg-[#11111b] border border-slate-200 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Globe className="w-4 h-4 text-indigo-500" />
                  Launch Custom Web or Cloud Game URL
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Play any web game or cloud platform right here through Eclipze&apos;s proxy
                </p>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const raw = webGameUrl.trim();
                  if (!raw) return;
                  const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
                  let hostLabel = normalized;
                  try {
                    hostLabel = new URL(normalized).hostname.replace(/^www\./i, '');
                  } catch {}
                  setActiveCloudSession({
                    game: {
                      id: `custom-${Date.now()}`,
                      title: hostLabel,
                      category: 'Arcade & Strategy',
                      accent: 'from-indigo-600 to-violet-700',
                      summary: 'Custom proxied cloud session',
                      methods: [{ label: `Custom · ${hostLabel}`, provider: hostLabel, url: normalized }],
                    },
                    methodIndex: 0,
                  });
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={webGameUrl}
                  onChange={(e) => setWebGameUrl(e.target.value)}
                  placeholder="https://play.xbox.com/"
                  className="w-56 sm:w-64 px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none"
                />
                <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold whitespace-nowrap">
                  Play Embedded
                </button>
              </form>
            </div>
          </div>
        );
      })()}

      {showBackToTop && (
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className={`fixed right-5 z-30 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-lg transition-all ${
            hasMusicBar ? 'bottom-20' : 'bottom-6'
          }`}
          title="Back to top"
        >
          <ArrowUp className="w-4 h-4" />
          Back to Top
        </button>
      )}
    </div>
  );
};

/* ---------------- 1. 2048 ---------------- */
function spawnTile(board: number[][]): number[][] {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return board;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const copy = board.map((row) => [...row]);
  copy[r][c] = Math.random() < 0.9 ? 2 : 4;
  return copy;
}

function init2048(): number[][] {
  return spawnTile(spawnTile(Array.from({ length: 4 }, () => [0, 0, 0, 0])));
}

const Game2048: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const [board, setBoard] = useState<number[][]>(init2048);
  const [score, setScore] = useState(0);

  const slideRow = (row: number[]): { next: number[]; gained: number } => {
    const filtered = row.filter((v) => v !== 0);
    let gained = 0;
    const merged: number[] = [];
    for (let i = 0; i < filtered.length; i++) {
      if (i + 1 < filtered.length && filtered[i] === filtered[i + 1]) {
        const val = filtered[i] * 2;
        merged.push(val);
        gained += val;
        i++;
      } else {
        merged.push(filtered[i]);
      }
    }
    while (merged.length < 4) merged.push(0);
    return { next: merged, gained };
  };

  const move = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      setBoard((prev) => {
        let work = prev.map((r) => [...r]);
        let totalGain = 0;
        if (dir === 'right') work = work.map((r) => [...r].reverse());
        if (dir === 'up' || dir === 'down') {
          work = [0, 1, 2, 3].map((c) => [work[0][c], work[1][c], work[2][c], work[3][c]]);
          if (dir === 'down') work = work.map((r) => [...r].reverse());
        }

        const slid = work.map((r) => {
          const res = slideRow(r);
          totalGain += res.gained;
          return res.next;
        });

        let restored = slid;
        if (dir === 'right') restored = restored.map((r) => [...r].reverse());
        if (dir === 'up' || dir === 'down') {
          if (dir === 'down') restored = restored.map((r) => [...r].reverse());
          restored = [0, 1, 2, 3].map((c) => [restored[0][c], restored[1][c], restored[2][c], restored[3][c]]);
        }

        if (JSON.stringify(restored) === JSON.stringify(prev)) return prev;
        setScore((s) => {
          const ns = s + totalGain;
          onScore(ns);
          return ns;
        });
        return spawnTile(restored);
      });
    },
    [onScore]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        if (document.activeElement?.tagName === 'INPUT') return;
        e.preventDefault();
        if (e.key === 'ArrowLeft') move('left');
        if (e.key === 'ArrowRight') move('right');
        if (e.key === 'ArrowUp') move('up');
        if (e.key === 'ArrowDown') move('down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const tileColor = (v: number) => {
    if (v === 0) return 'bg-slate-200 dark:bg-white/[0.04] text-transparent';
    if (v <= 4) return 'bg-slate-300 dark:bg-slate-700 text-slate-900 dark:text-white';
    if (v <= 16) return 'bg-amber-500 text-white';
    if (v <= 64) return 'bg-orange-600 text-white';
    if (v <= 256) return 'bg-indigo-600 text-white';
    return 'bg-emerald-600 text-white';
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-6">
        <div className="text-sm font-mono tabular-nums text-slate-800 dark:text-white">Score: {score}</div>
        <button
          onClick={() => {
            setBoard(init2048());
            setScore(0);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 text-xs font-medium text-slate-800 dark:text-white"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2.5 p-3 rounded-2xl bg-slate-100 dark:bg-black/50 border border-slate-200 dark:border-white/10">
        {board.flat().map((v, idx) => (
          <div
            key={idx}
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-xl flex items-center justify-center font-mono text-lg sm:text-xl font-bold tabular-nums transition-colors ${tileColor(v)}`}
          >
            {v || ''}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button onClick={() => move('left')} className="p-2 rounded-lg bg-slate-100 dark:bg-white/10"><ArrowLeft className="w-4 h-4" /></button>
        <button onClick={() => move('up')} className="p-2 rounded-lg bg-slate-100 dark:bg-white/10"><ArrowUp className="w-4 h-4" /></button>
        <button onClick={() => move('down')} className="p-2 rounded-lg bg-slate-100 dark:bg-white/10"><ArrowDown className="w-4 h-4" /></button>
        <button onClick={() => move('right')} className="p-2 rounded-lg bg-slate-100 dark:bg-white/10"><ArrowRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
};

/* ---------------- 2. NEON SNAKE ---------------- */
const GameSnake: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [wrapWalls, setWrapWalls] = useState(true);
  const [gameOver, setGameOver] = useState(false);
  const [runId, setRunId] = useState(0);
  const dirRef = useRef<{ x: number; y: number }>({ x: 1, y: 0 });

  useEffect(() => {
    setGameOver(false);
    setScore(0);
    dirRef.current = { x: 1, y: 0 };
    const grid = 20;
    let snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
    let food = { x: 15, y: 10 };

    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (e.key === 'ArrowUp' && dirRef.current.y !== 1) dirRef.current = { x: 0, y: -1 };
      if (e.key === 'ArrowDown' && dirRef.current.y !== -1) dirRef.current = { x: 0, y: 1 };
      if (e.key === 'ArrowLeft' && dirRef.current.x !== 1) dirRef.current = { x: -1, y: 0 };
      if (e.key === 'ArrowRight' && dirRef.current.x !== -1) dirRef.current = { x: 1, y: 0 };
    };
    window.addEventListener('keydown', onKey);

    const timer = setInterval(() => {
      const head = { x: snake[0].x + dirRef.current.x, y: snake[0].y + dirRef.current.y };
      if (wrapWalls) {
        head.x = (head.x + grid) % grid;
        head.y = (head.y + grid) % grid;
      } else if (head.x < 0 || head.x >= grid || head.y < 0 || head.y >= grid) {
        setGameOver(true);
        clearInterval(timer);
        return;
      }

      if (snake.some((s) => s.x === head.x && s.y === head.y)) {
        setGameOver(true);
        clearInterval(timer);
        return;
      }

      snake = [head, ...snake];
      if (head.x === food.x && head.y === food.y) {
        setScore((s) => {
          const ns = s + 10;
          onScore(ns);
          return ns;
        });
        food = { x: Math.floor(Math.random() * grid), y: Math.floor(Math.random() * grid) };
      } else {
        snake.pop();
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#090910';
      ctx.fillRect(0, 0, 360, 360);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(food.x * 18 + 2, food.y * 18 + 2, 14, 14);
      snake.forEach((seg, idx) => {
        ctx.fillStyle = idx === 0 ? '#34d399' : '#10b981';
        ctx.fillRect(seg.x * 18 + 1, seg.y * 18 + 1, 16, 16);
      });
    }, 115);

    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [runId, wrapWalls, onScore]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs">
        <span className="font-mono tabular-nums font-semibold">Score: {score}</span>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={wrapWalls} onChange={(e) => setWrapWalls(e.target.checked)} />
          Wrap Walls
        </label>
        <button onClick={() => setRunId((r) => r + 1)} className="px-3 py-1 rounded bg-slate-100 dark:bg-white/10">
          Restart
        </button>
      </div>
      <canvas ref={canvasRef} width={360} height={360} className="rounded-xl border border-slate-200 dark:border-white/10" />
      {gameOver && <div className="text-xs font-semibold text-rose-500">Game Over — Click Restart to play again</div>}
      <div className="flex items-center gap-2">
        <button onClick={() => { if (dirRef.current.x !== 1) dirRef.current = { x: -1, y: 0 }; }} className="p-2 rounded-lg bg-slate-100 dark:bg-white/10"><ArrowLeft className="w-4 h-4" /></button>
        <button onClick={() => { if (dirRef.current.y !== 1) dirRef.current = { x: 0, y: -1 }; }} className="p-2 rounded-lg bg-slate-100 dark:bg-white/10"><ArrowUp className="w-4 h-4" /></button>
        <button onClick={() => { if (dirRef.current.y !== -1) dirRef.current = { x: 0, y: 1 }; }} className="p-2 rounded-lg bg-slate-100 dark:bg-white/10"><ArrowDown className="w-4 h-4" /></button>
        <button onClick={() => { if (dirRef.current.x !== -1) dirRef.current = { x: 1, y: 0 }; }} className="p-2 rounded-lg bg-slate-100 dark:bg-white/10"><ArrowRight className="w-4 h-4" /></button>
      </div>
    </div>
  );
};

/* ---------------- 3. BLOCK DROP (TETRIS) ---------------- */
const TETROMINOS = [
  [[1, 1, 1, 1]],
  [[1, 1], [1, 1]],
  [[0, 1, 0], [1, 1, 1]],
  [[1, 0, 0], [1, 1, 1]],
  [[0, 0, 1], [1, 1, 1]],
  [[1, 1, 0], [0, 1, 1]],
  [[0, 1, 1], [1, 1, 0]],
];
const TETRO_COLORS = ['#06b6d4', '#eab308', '#8b5cf6', '#f97316', '#3b82f6', '#ef4444', '#10b981'];

const GameTetris: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    setScore(0);
    const cols = 10;
    const rows = 18;
    const board = Array.from({ length: rows }, () => Array(cols).fill(0));
    let pieceIdx = Math.floor(Math.random() * TETROMINOS.length);
    let shape = TETROMINOS[pieceIdx].map((r) => [...r]);
    let px = 3;
    let py = 0;

    const collides = (s: number[][], nx: number, ny: number) => {
      for (let r = 0; r < s.length; r++) {
        for (let c = 0; c < s[r].length; c++) {
          if (!s[r][c]) continue;
          const bx = nx + c;
          const by = ny + r;
          if (bx < 0 || bx >= cols || by >= rows || (by >= 0 && board[by][bx])) return true;
        }
      }
      return false;
    };

    const rotate = (s: number[][]) => s[0].map((_, i) => s.map((row) => row[i]).reverse());

    const draw = () => {
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#090910';
      ctx.fillRect(0, 0, 220, 396);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (board[r][c]) {
            ctx.fillStyle = TETRO_COLORS[board[r][c] - 1];
            ctx.fillRect(c * 22 + 1, r * 22 + 1, 20, 20);
          }
        }
      }
      ctx.fillStyle = TETRO_COLORS[pieceIdx];
      for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
          if (shape[r][c]) ctx.fillRect((px + c) * 22 + 1, (py + r) * 22 + 1, 20, 20);
        }
      }
    };

    const lockPiece = () => {
      for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
          if (shape[r][c] && py + r >= 0) board[py + r][px + c] = pieceIdx + 1;
        }
      }
      let cleared = 0;
      for (let r = rows - 1; r >= 0; r--) {
        if (board[r].every((v) => v > 0)) {
          board.splice(r, 1);
          board.unshift(Array(cols).fill(0));
          cleared++;
          r++;
        }
      }
      if (cleared > 0) {
        setScore((s) => {
          const ns = s + cleared * 100;
          onScore(ns);
          return ns;
        });
      }
      pieceIdx = Math.floor(Math.random() * TETROMINOS.length);
      shape = TETROMINOS[pieceIdx].map((r) => [...r]);
      px = 3;
      py = 0;
      if (collides(shape, px, py)) {
        for (let r = 0; r < rows; r++) board[r].fill(0);
        setScore(0);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (e.key === 'ArrowLeft' && !collides(shape, px - 1, py)) px--;
      if (e.key === 'ArrowRight' && !collides(shape, px + 1, py)) px++;
      if (e.key === 'ArrowDown' && !collides(shape, px, py + 1)) py++;
      if (e.key === 'ArrowUp') {
        const rot = rotate(shape);
        if (!collides(rot, px, py)) shape = rot;
      }
      draw();
    };
    window.addEventListener('keydown', onKey);

    const timer = setInterval(() => {
      if (!collides(shape, px, py + 1)) py++;
      else lockPiece();
      draw();
    }, 420);

    draw();
    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [runId, onScore]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs">
        <span className="font-mono tabular-nums font-semibold">Score: {score}</span>
        <span className="text-slate-500">Use Arrow Keys (Up = Rotate)</span>
        <button onClick={() => setRunId((r) => r + 1)} className="px-3 py-1 rounded bg-slate-100 dark:bg-white/10">Restart</button>
      </div>
      <canvas ref={canvasRef} width={220} height={396} className="rounded-xl border border-slate-200 dark:border-white/10" />
    </div>
  );
};

/* ---------------- 4. MINESWEEPER ---------------- */
interface MineCell { mine: boolean; open: boolean; flag: boolean; adj: number }
function buildMines(size = 9, mineCount = 10): MineCell[][] {
  const g: MineCell[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => ({ mine: false, open: false, flag: false, adj: 0 }))
  );
  let placed = 0;
  while (placed < mineCount) {
    const r = Math.floor(Math.random() * size);
    const c = Math.floor(Math.random() * size);
    if (!g[r][c].mine) {
      g[r][c].mine = true;
      placed++;
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (g[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (g[r + dr]?.[c + dc]?.mine) count++;
        }
      }
      g[r][c].adj = count;
    }
  }
  return g;
}

const GameMinesweeper: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const [grid, setGrid] = useState<MineCell[][]>(() => buildMines());
  const [flagMode, setFlagMode] = useState(false);
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const reveal = (r: number, c: number) => {
    if (status !== 'playing') return;
    setGrid((prev) => {
      const next = prev.map((row) => row.map((cell) => ({ ...cell })));
      if (flagMode) {
        if (!next[r][c].open) next[r][c].flag = !next[r][c].flag;
        return next;
      }
      if (next[r][c].flag || next[r][c].open) return prev;
      if (next[r][c].mine) {
        next.forEach((row) => row.forEach((cell) => { if (cell.mine) cell.open = true; }));
        setStatus('lost');
        return next;
      }
      const flood = (rr: number, cc: number) => {
        if (!next[rr]?.[cc] || next[rr][cc].open || next[rr][cc].mine) return;
        next[rr][cc].open = true;
        if (next[rr][cc].adj === 0) {
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) flood(rr + dr, cc + dc);
        }
      };
      flood(r, c);
      const safeLeft = next.flat().filter((cell) => !cell.mine && !cell.open).length;
      if (safeLeft === 0) {
        setStatus('won');
        onScore(100);
      }
      return next;
    });
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-3 text-xs">
        <button
          onClick={() => setFlagMode((f) => !f)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium ${
            flagMode ? 'bg-amber-500 text-white' : 'bg-slate-100 dark:bg-white/10'
          }`}
        >
          <Flag className="w-3.5 h-3.5" />
          {flagMode ? 'Flag Mode ON' : 'Dig Mode'}
        </button>
        <button
          onClick={() => {
            setGrid(buildMines());
            setStatus('playing');
          }}
          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10"
        >
          New Board
        </button>
        {status !== 'playing' && (
          <span className={`font-semibold ${status === 'won' ? 'text-emerald-500' : 'text-rose-500'}`}>
            {status === 'won' ? 'Cleared!' : 'Mine Hit!'}
          </span>
        )}
      </div>
      <div className="grid grid-cols-9 gap-1 p-2 rounded-xl bg-slate-100 dark:bg-black/40 border border-slate-200 dark:border-white/10">
        {grid.map((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              onClick={() => reveal(r, c)}
              className={`w-8 h-8 rounded text-xs font-mono font-bold flex items-center justify-center ${
                cell.open
                  ? cell.mine
                    ? 'bg-rose-600 text-white'
                    : 'bg-white dark:bg-white/10 text-slate-900 dark:text-white'
                  : 'bg-slate-300 dark:bg-slate-700 hover:bg-slate-400 dark:hover:bg-slate-600'
              }`}
            >
              {cell.open ? (cell.mine ? '*' : cell.adj || '') : cell.flag ? 'F' : ''}
            </button>
          ))
        )}
      </div>
    </div>
  );
};

/* ---------------- 5. BRICK BREAKER ---------------- */
const GameBreakout: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    setScore(0);
    let paddleX = 160;
    let ballX = 200;
    let ballY = 250;
    let dx = 3;
    let dy = -3;
    const bricks: Array<{ x: number; y: number; alive: boolean }> = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 7; c++) bricks.push({ x: c * 54 + 12, y: r * 22 + 24, alive: true });
    }

    const onMove = (e: MouseEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      paddleX = Math.max(0, Math.min(320, e.clientX - rect.left - 40));
    };
    const canvasEl = canvasRef.current;
    canvasEl?.addEventListener('mousemove', onMove);

    let anim = 0;
    const loop = () => {
      ballX += dx;
      ballY += dy;
      if (ballX < 6 || ballX > 394) dx = -dx;
      if (ballY < 6) dy = -dy;
      if (ballY > 280 && ballY < 292 && ballX > paddleX && ballX < paddleX + 80) dy = -Math.abs(dy);
      if (ballY > 310) {
        ballX = 200;
        ballY = 230;
        dy = -3;
      }

      for (const b of bricks) {
        if (b.alive && ballX > b.x && ballX < b.x + 48 && ballY > b.y && ballY < b.y + 14) {
          b.alive = false;
          dy = -dy;
          setScore((s) => {
            const ns = s + 25;
            onScore(ns);
            return ns;
          });
        }
      }

      const ctx = canvasEl?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#090910';
        ctx.fillRect(0, 0, 400, 310);
        bricks.forEach((b, i) => {
          if (!b.alive) return;
          ctx.fillStyle = i % 2 ? '#6366f1' : '#10b981';
          ctx.fillRect(b.x, b.y, 48, 14);
        });
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(paddleX, 285, 80, 10);
        ctx.beginPath();
        ctx.arc(ballX, ballY, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
      }
      anim = requestAnimationFrame(loop);
    };
    anim = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(anim);
      canvasEl?.removeEventListener('mousemove', onMove);
    };
  }, [runId, onScore]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs">
        <span className="font-mono tabular-nums font-semibold">Score: {score}</span>
        <span className="text-slate-500">Move mouse over canvas to control paddle</span>
        <button onClick={() => setRunId((r) => r + 1)} className="px-3 py-1 rounded bg-slate-100 dark:bg-white/10">Reset</button>
      </div>
      <canvas ref={canvasRef} width={400} height={310} className="rounded-xl border border-slate-200 dark:border-white/10 max-w-full" />
    </div>
  );
};

/* ---------------- 6. FLAPPY ORBIT ---------------- */
const GameFlappy: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const flapRef = useRef<() => void>(() => {});

  useEffect(() => {
    let y = 140;
    let vy = 0;
    let pipeX = 360;
    let gapY = 120;
    let currentScore = 0;

    flapRef.current = () => {
      vy = -5.4;
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        vy = -5.4;
      }
    };
    window.addEventListener('keydown', onKey);

    let anim = 0;
    const loop = () => {
      vy += 0.28;
      y += vy;
      pipeX -= 2.4;
      if (pipeX < -40) {
        pipeX = 380;
        gapY = 60 + Math.random() * 140;
        currentScore++;
        setScore(currentScore);
        onScore(currentScore);
      }

      const hitPipe = pipeX < 94 && pipeX + 40 > 66 && (y < gapY - 45 || y > gapY + 45);
      if (y > 290 || y < 0 || hitPipe) {
        y = 140;
        vy = 0;
        pipeX = 360;
        currentScore = 0;
        setScore(0);
      }

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#090910';
        ctx.fillRect(0, 0, 360, 300);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(pipeX, 0, 40, gapY - 45);
        ctx.fillRect(pipeX, gapY + 45, 40, 300);
        ctx.beginPath();
        ctx.arc(80, y, 12, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
      }
      anim = requestAnimationFrame(loop);
    };
    anim = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(anim);
      window.removeEventListener('keydown', onKey);
    };
  }, [onScore]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center gap-4 text-xs">
        <span className="font-mono tabular-nums font-semibold">Pillars Cleared: {score}</span>
        <span className="text-slate-500">Click canvas or press Space to boost</span>
      </div>
      <canvas
        ref={canvasRef}
        width={360}
        height={300}
        onClick={() => flapRef.current()}
        className="rounded-xl border border-slate-200 dark:border-white/10 cursor-pointer"
      />
    </div>
  );
};

/* ---------------- 7. TIC-TAC-TOE MINIMAX AI ---------------- */
const GameTicTacToe: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const [board, setBoard] = useState<Array<string | null>>(Array(9).fill(null));
  const [wins, setWins] = useState(0);

  const checkWinner = (b: Array<string | null>) => {
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];
    for (const [a, b1, c] of lines) {
      if (b[a] && b[a] === b[b1] && b[a] === b[c]) return b[a];
    }
    return b.every(Boolean) ? 'Draw' : null;
  };

  const minimax = (b: Array<string | null>, isMax: boolean): number => {
    const w = checkWinner(b);
    if (w === 'O') return 10;
    if (w === 'X') return -10;
    if (w === 'Draw') return 0;
    let best = isMax ? -Infinity : Infinity;
    for (let i = 0; i < 9; i++) {
      if (!b[i]) {
        b[i] = isMax ? 'O' : 'X';
        const score = minimax(b, !isMax);
        b[i] = null;
        best = isMax ? Math.max(best, score) : Math.min(best, score);
      }
    }
    return best;
  };

  const handleClick = (idx: number) => {
    if (board[idx] || checkWinner(board)) return;
    const next = [...board];
    next[idx] = 'X';
    const w1 = checkWinner(next);
    if (w1) {
      setBoard(next);
      if (w1 === 'X') {
        const nw = wins + 1;
        setWins(nw);
        onScore(nw);
      }
      return;
    }
    let bestMove = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (!next[i]) {
        next[i] = 'O';
        const s = minimax(next, false);
        next[i] = null;
        if (s > bestScore) {
          bestScore = s;
          bestMove = i;
        }
      }
    }
    if (bestMove >= 0) next[bestMove] = 'O';
    setBoard(next);
  };

  const winner = checkWinner(board);

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="text-xs font-medium text-slate-500">
        {winner ? (winner === 'Draw' ? 'Draw!' : `${winner} Wins!`) : 'You are X · AI is O'}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {board.map((cell, idx) => (
          <button
            key={idx}
            onClick={() => handleClick(idx)}
            className="w-20 h-20 rounded-xl bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-2xl font-bold text-slate-900 dark:text-white"
          >
            {cell}
          </button>
        ))}
      </div>
      <button onClick={() => setBoard(Array(9).fill(null))} className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold">
        Play Again
      </button>
    </div>
  );
};

/* ---------------- 8. MEMORY MATRIX ---------------- */
const SYMBOLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
function makeCards() {
  return [...SYMBOLS, ...SYMBOLS].sort(() => Math.random() - 0.5).map((sym, idx) => ({ id: idx, sym, matched: false }));
}

const GameMemory: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const [cards, setCards] = useState(makeCards);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);

  const flipCard = (idx: number) => {
    if (flipped.length === 2 || flipped.includes(idx) || cards[idx].matched) return;
    const nextFlipped = [...flipped, idx];
    setFlipped(nextFlipped);
    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = nextFlipped;
      if (cards[a].sym === cards[b].sym) {
        setTimeout(() => {
          setCards((prev) => {
            const updated = prev.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c));
            if (updated.every((c) => c.matched)) onScore(Math.max(10, 100 - moves * 3));
            return updated;
          });
          setFlipped([]);
        }, 250);
      } else {
        setTimeout(() => setFlipped([]), 650);
      }
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex items-center gap-4 text-xs">
        <span className="font-mono tabular-nums">Moves: {moves}</span>
        <button
          onClick={() => {
            setCards(makeCards());
            setFlipped([]);
            setMoves(0);
          }}
          className="px-3 py-1 rounded bg-slate-100 dark:bg-white/10"
        >
          Shuffle
        </button>
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        {cards.map((c, idx) => {
          const open = c.matched || flipped.includes(idx);
          return (
            <button
              key={c.id}
              onClick={() => flipCard(idx)}
              className={`w-16 h-16 rounded-xl font-mono text-lg font-bold transition-colors ${
                open ? 'bg-indigo-600 text-white' : 'bg-slate-200 dark:bg-white/10 text-transparent'
              }`}
            >
              {open ? c.sym : '?'}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------- 9. REFLEX AIM LAB ---------------- */
const GameAimTrainer: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const [hits, setHits] = useState(0);
  const [timeLeft, setTimeLeft] = useState(30);
  const [running, setRunning] = useState(false);
  const [pos, setPos] = useState({ x: 50, y: 50 });

  useEffect(() => {
    if (!running) return;
    if (timeLeft <= 0) {
      setRunning(false);
      onScore(hits);
      return;
    }
    const id = setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => clearTimeout(id);
  }, [running, timeLeft, hits, onScore]);

  return (
    <div className="w-full max-w-lg flex flex-col items-center gap-3">
      <div className="flex items-center gap-5 text-xs font-mono tabular-nums">
        <span>Hits: {hits}</span>
        <span>Time: {timeLeft}s</span>
        <button
          onClick={() => {
            setHits(0);
            setTimeLeft(30);
            setRunning(true);
          }}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-sans font-semibold"
        >
          {running ? 'Restart' : 'Start 30s Run'}
        </button>
      </div>
      <div className="relative w-full h-72 rounded-xl bg-slate-100 dark:bg-black/50 border border-slate-200 dark:border-white/10 overflow-hidden">
        {running && (
          <button
            onClick={() => {
              setHits((h) => h + 1);
              setPos({ x: 10 + Math.random() * 80, y: 12 + Math.random() * 76 });
            }}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-rose-500 hover:bg-rose-400 border-2 border-white shadow"
            aria-label="Target"
          />
        )}
      </div>
    </div>
  );
};

/* ---------------- 10. VELOCITY TYPING TEST ---------------- */
const SAMPLE_SENTENCES = [
  'Encrypted proxy routing keeps browsing fast and private across networks.',
  'Modern web applications combine crisp typography with responsive state.',
  'Built-in cinema theater delivers seamless streaming inside your workspace.',
];

const GameTypingTest: React.FC<{ onScore: (s: number) => void }> = ({ onScore }) => {
  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [wpm, setWpm] = useState(0);

  const target = SAMPLE_SENTENCES[idx];

  const handleChange = (val: string) => {
    if (!startedAt) setStartedAt(Date.now());
    setTyped(val);
    if (val === target && startedAt) {
      const minutes = Math.max(0.02, (Date.now() - startedAt) / 60000);
      const words = target.split(' ').length;
      const calcWpm = Math.round(words / minutes);
      setWpm(calcWpm);
      onScore(calcWpm);
    }
  };

  return (
    <div className="w-full max-w-xl space-y-4">
      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
        <span>Last WPM: {wpm}</span>
        <button
          onClick={() => {
            setIdx((i) => (i + 1) % SAMPLE_SENTENCES.length);
            setTyped('');
            setStartedAt(null);
          }}
          className="px-3 py-1 rounded bg-slate-100 dark:bg-white/10 font-sans"
        >
          Next Prompt
        </button>
      </div>
      <div className="p-4 rounded-xl bg-slate-100 dark:bg-black/40 font-mono text-sm leading-relaxed">
        {target.split('').map((ch, i) => {
          const color =
            i >= typed.length
              ? 'text-slate-400'
              : typed[i] === ch
              ? 'text-emerald-500'
              : 'text-rose-500 underline';
          return (
            <span key={i} className={color}>
              {ch}
            </span>
          );
        })}
      </div>
      <input
        type="text"
        value={typed}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Start typing the prompt above..."
        className="w-full px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-white/10 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
      />
    </div>
  );
};
