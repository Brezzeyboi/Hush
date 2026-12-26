"use strict";
// Hush line drawings on a shared 24-unit grid.
const ring = "M12 2.8a9.2 9.2 0 1 1-.01 0Z";
const tiny = "M12 9a3 3 0 1 1-.01 0Z";
const cloud = "M7 18H6a4.4 4.4 0 0 1-.5-8.8A6.3 6.3 0 0 1 18 10a4 4 0 0 1 0 8h-1";
const sleeve = "M4 5Q4 3 6 3h12q2 0 2 2v14q0 3-2.4 1.7L12 17l-5.6 3.7Q4 22 4 19Z";
const glyphs={
  Speaker:"M3 9h4l5-4q1-.8 1 .6v12.8q0 1.4-1 .6l-5-4H3q-1 0-1-1v-4q0-1 1-1ZM16.6 9a4.8 4.8 0 0 1 0 6M19.4 6a9 9 0 0 1 0 12",
  Quiet:"M3 9h4l5-4q1-.8 1 .6v12.8q0 1.4-1 .6l-5-4H3q-1 0-1-1v-4q0-1 1-1ZM17 10l4 4m0-4-4 4",
  Bluetooth:"M5 7l13 10-6 5V2l6 5L5 17",
  Devices:"M11 17H5Q2 17 2 14V6Q2 3 5 3H17Q20 3 20 6M6 21H11M9 17V21M15 11Q15 9 17 9H20Q22 9 22 11V19Q22 21 20 21H17Q15 21 15 19Z",
  Play:"M6 5Q6 2 8.7 3.6L20 10.4q2.5 1.6 0 3.2L8.7 20.4Q6 22 6 19Z",
  Pause:"M5 5q0-1 1-1h3q1 0 1 1v14q0 1-1 1H6q-1 0-1-1ZM14 5q0-1 1-1h3q1 0 1 1v14q0 1-1 1h-3q-1 0-1-1Z",
  SkipForward:"M4 6q0-2 2-.9L16 11q1.7 1 0 2L6 19q-2 1-2-1ZM19.5 5v14",
  SkipBack:"M20 6q0-2-2-.9L8 11q-1.7 1 0 2l10 6q2 1 2-1ZM4.5 5v14",
  Heart:"M12 20.5C9 18.3 2 14 2 8.5 2 3 9 1.5 12 7c3-5.5 10-4 10 1.5 0 5.5-7 9.8-10 12Z",
  Moon:"M14 3A9.2 9.2 0 1 0 21 15 8.4 8.4 0 0 1 14 3Z",
  Shuffle:"M3 6h1c8 0 7 12 15 12h2m-3-3 3 3-3 3M3 18q4 0 6-3m5-6q2-3 6-3h1m-3-3 3 3-3 3",
  Repeat:"M4 11V9q0-4 5-4h10m-3-3 3 3-3 3M20 13v2q0 4-5 4H5m3-3-3 3 3 3",
  Repeat1:"M4 11V9q0-4 5-4h10m-3-3 3 3-3 3M20 13v2q0 4-5 4H5m3-3-3 3 3 3M10.5 10.5 13 9v6",
  Radio:tiny+"M7 7Q2 12 7 17M17 7q5 5 0 10M4 4q-8 8 0 16M20 4q8 8 0 16",
  Search:"M10.5 3a7.5 7.5 0 1 0 .1 0ZM16 16l5 5",
  ChevronLeft:"M14.8 5 8 12l6.8 7", ChevronRight:"M9 5l6.8 7L9 19",ChevronDown:"M5 9l7 6.6L19 9",
  ArrowLeft:"M21 12H3m7-7-7 7 7 7",ArrowRight:"M3 12h18m-7-7 7 7-7 7",
  X:"M6 6l12 12M6 18 18 6",Check:"M4 12l5.4 5.4L20 6.8",Plus:"M4 12h16M12 4v16",Minus:"M4 12h16",
  CircleCheck:ring+"M7.7 12l3 3 5.7-6",
  Disc3:ring+tiny+"M6 12a6 6 0 0 1 6-6m6 6a6 6 0 0 1-6 6",
  Orbit:"M12 5a7 7 0 1 0 .1 0M4 12Q-4 23 13 14T19 6",
  Zap:"M14 2 4 14h7l-1 8 10-12h-7Z",
  Wind:"M3 8h10c5 0 4-7 0-5M2 12h17c4 0 4-6 1-6M5 16h9c4 0 3 7-1 5",
  Route:"M5 5h11c5 0 5 7 0 7H8c-5 0-5 7 0 7h11M4 4v2M20 18v2",
  Cloud:cloud+"M7 18h10",CloudOff:cloud+"M3 3l18 18",CloudRain:cloud+"M10 16l-1 4M14 17l-1 4",
  AudioLines:"M3 10v4M7.5 6v12M12 3v18M16.5 8v8M21 10v4",
  ChartNoAxesColumn:"M5 12v8M12 4v16M19 8v12",
  Settings2:"M3 7h9m6 0h3M3 17h3m6 0h9M15 4a3 3 0 1 0 .1 0M9 14a3 3 0 1 0 .1 0",
  SlidersHorizontal:"M3 5h18M3 12h18M3 19h18M7 3v4M17 10v4M10 17v4",
  SlidersVertical:"M5 3v18M12 3v18M19 3v18M3 8h4M10 17h4M17 6h4",
  UserRound:"M12 3a4.2 4.2 0 1 0 .01 0M4 21c0-9 16-9 16 0",
  UsersRound:"M9 4a4 4 0 1 0 .01 0M2 20c0-8 14-8 14 0M16 4q6 4 0 8M18 15q4 1 4 5",
  ListMusic:"M3 5h17M3 12h9M3 19h6M15 10l7 5-7 5Z",
  ListOrdered:"M3 5h1M3 12h1M3 19h1M9 5h12M9 12h12M9 19h10",
  ListPlus:"M3 5h17M3 12h8M3 19h6M13 16h9M17.5 11.5v9",
  ListEnd:"M3 5h17M3 12h8M3 19h6M17 10v10m-4-4 4 4 4-4",
  GripHorizontal:"M5 9h14M5 15h14",
  FolderOpen:"M3 18V6q0-2 2-2h4l3 3h7q2 0 2 2M3 19l2-8h17l-2 8Z",
  FolderHeart:"M6 19H5q-2 0-2-2V6q0-2 2-2h4l3 3h7q2 0 2 2v8q0 2-2 2h-1M12 18q-7-5-3-7 2-1 3 1 1-2 3-1 4 2-3 7Z",
  History:"M3 10a9 9 0 1 1 1 7M3 5v5h5M12 7v6l3 2",RefreshCw:"M20 9A8.5 8.5 0 0 0 4 8m16-4v5h-5M4 15a8.5 8.5 0 0 0 16 1M4 20v-5h5",
  LoaderCircle:"M21 12a9 9 0 1 1-9-9",Bookmark:sleeve,BookmarkCheck:sleeve+"M8 10l3 3 5-6",
  Info:ring+"M12 11v5m0-9v.2",Smartphone:"M5 6q0-4 4-4h6q4 0 4 4v12q0 4-4 4H9q-4 0-4-4ZM10 18h4",
  Captions:"M2 8q0-4 4-4h12q4 0 4 4v8q0 4-4 4H6q-4 0-4-4ZM6 10h5m3 0h4M6 14h2m3 0h7",
  Languages:"M2 6h12M8 3v3m3 0Q10 14 3 17M5 10l6 6M12 21l5-12 5 12M14 17h6",
  Upload:"M3 16q0 5 4 5h10q4 0 4-5M12 16V3m-5 5 5-5 5 5",Download:"M3 16q0 5 4 5h10q4 0 4-5M12 3v12m-5-5 5 5 5-5",
  Pencil:"M4 16 16 4q4-3 5 3L9 19l-6 2ZM14 6l4 4",Trash2:"M3 6h18M9 3h6M6 6l1 14h10l1-14M10 10v6M14 10v6",
  Link2:"M10 7h-2a5 5 0 0 0 0 10h2M14 7h2a5 5 0 0 1 0 10h-2M8 12h8",
  Copy:"M5 15H3V4h12v2M8 9h12v12H8Z",
  Palette:"M12 3C0 3 0 20 11 21c7 1-2-7 5-7s7-11-4-11ZM7 11v.3M11 7v.3M16 8v.3"
};
function I(n) {
  const inside=n==="Ellipsis" ? [5,12,19].map(x=>'<circle cx="'+x+'" cy="12" r="1.7" fill="currentColor" stroke="none"/>').join("") : '<path d="'+(glyphs[n]||ring)+'"/>';
  return '<svg aria-hidden="true" viewBox="0 0 24 24" class="glyph '+(n==="LoaderCircle"?"loading":"")+'" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" fill="none">'+inside+"</svg>";
}
