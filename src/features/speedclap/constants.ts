export const SPEED_CLAPPER = "speed-clapper";
export const RECORD_VIDEO_URL = "https://example.com/addison-speed-clap-video";
export const RECORD_HOLDER_URL = "https://www.guinnessworldrecords.com/world-records/most-claps-in-a-minute";

export type Run = { text: string; href?: string };

export const SPEED_CLAPPER_STORY: Run[][] = [
  [{ text: "Howdy! I'm the fastest clapper in the world. My record is 1175 claps in one minute, you can see the video " }, { text: "here", href: RECORD_VIDEO_URL }, { text: "." }],
  [
    { text: "Well... I'm only sort of the fastest. Guinness rejected my submission and right now the fastest clapper is this bum " },
    { text: "Dalton Meyer", href: RECORD_HOLDER_URL },
    { text: " with a measly 1140 claps in one minute." },
  ],
  [
    {
      text: "I trained for five months straight, I gobbled creatine, and I drank four cups of coffee each time. I injured myself from clapping too fast. I pushed myself to the absolute limit, and what did Guinness do? They shot me down, destroyed my dreams, and spat on me (basically). One day soon I will succeed...",
    },
  ],
];

export const SPEED_CLAPPER_BLURB = SPEED_CLAPPER_STORY.map((p) => p.map((r) => r.text).join("")).join(" ");
