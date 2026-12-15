import {
  sandwich,
  reset,
  cremebrulee,
  eggshell,
  pancake,
  kumquat,
  gnocchi,
  waffle,
  cheesecake0,
  giveHint,
  cheesecake1,
  cheesecake2,
  cheesecake3,
  cheesecake4,
} from "./handlers";
import {
  changelogVisible,
  partyModeActive,
  setChangelogVisible,
  setPartyModeActive,
} from "./state";

import type { Key } from "../secrets/keys";
import { WORDS, wordUnlock } from "../secrets/words";
import { ready } from "../secrets/waiting";
import { pocket } from "../pocket";
import { speedClapperUnlocked } from "../features/speedclap/source";

export interface Secret {
  hash: string;
  id: string;
  keys?: Key[];
  chain?: true;
  gate?: () => boolean;
  after?: string;
  quiet?: true;
  onUnlock: () => void;
}

// There are no secrets you can find in the codebase. But I'll give you just this one: ask the DNS.
export const secrets: Secret[] = [
  {
    hash: "defd366dfb7858db279a4bedcf8fa6be6195b6ad817fd38504e52406c3dc797a",
    id: "sandwich",
    onUnlock: sandwich,
  },
  {
    hash: "d201cbb3301653ecc4764d351c73afa79420b5c5c471673e7bef06aa9c82cb94",
    id: "past",
    onUnlock: () => setChangelogVisible(!changelogVisible()),
  },
  {
    hash: "678d17c5cc93650ae1103104773895cce95b38cba1eea62bc678701a6961b8f5",
    id: "party",
    keys: ["party"],
    onUnlock: () => setPartyModeActive(!partyModeActive()),
  },
  {
    hash: "037525c583a2ca4e3a5ff24c475b9d6070e2314c6295674b6a87b1ad5f61afc7",
    id: "mask",
    onUnlock: () => cremebrulee(),
  },
  {
    hash: "08d25679c37f07b2605a15537c7f5338f020c5887c35a46469aa51bd3e189b53",
    id: "rainbow",
    onUnlock: () => eggshell(),
  },
  {
    hash: "1716131c789f581164846ebe440c4edc7a315f35b96efe7cc0083a2900cde67f",
    id: "emoji",
    onUnlock: () => pancake(),
  },
  {
    hash: "223ef71359c426788e306b6bfe08a07201519827eb9787179261d504fa4fe11c",
    id: "image",
    onUnlock: () => waffle(),
  },
  {
    hash: "32d1abff5e189d2736c4a126c7da616f51a7f569bdd2572354898c21a0271446",
    id: "flyer",
    onUnlock: () => kumquat(),
  },
  {
    hash: "64e2cd93723972a599b18aaf3a65de0b07925794620247d653525c2e2122da5e",
    id: "hint",
    onUnlock: () =>
      giveHint(
        "0ca76bdbd3232953dfe0c1dd519c6cc0913d7943bddaee32236b5314c48fe6dc1ca1fd2d5aa4f64ab7c0a2cec9ba2a488128235456557038f1f96ae36a6d1141e89c7e7fc5312ab33d449cc3"
      ),
  },
  {
    hash: "19da12d7b74ec10efb398e9c6930a837ecdd1ae848318d54e1abdb3db8a38652",
    id: "normalize",
    onUnlock: () => reset(),
  },
  {
    hash: "d417d021f3f3bbb5a0d86ec88187316ae9d9e7a5a8902c26fad644d806f34908",
    id: "tune",
    onUnlock: () => gnocchi(),
  },
  {
    hash: "624fea22c51974a45962a8d4db89ef7bed04ecf9d15961fe69a7019a69527b2f",
    id: "persona0",
    onUnlock: () => cheesecake0(),
  },
  {
    hash: "1ae9c4f5336214779a8b3d7795df4d0cda049a41e92572a1da4946c0f6cfac2e",
    id: "persona1",
    onUnlock: () => cheesecake1(),
  },
  {
    hash: "91c703301fe7fc4e742b8df9cee991b64cef9905639a4a6b01dfe1f71d1efeef",
    id: "persona2",
    onUnlock: () => cheesecake2(),
  },
  {
    hash: "d5c716208f14e5de54130ac710ae53e01909cb7f5d0f8154eb7700da7bc84cd3",
    id: "persona3",
    onUnlock: () => cheesecake3(),
  },
  {
    hash: "acdef85c3471822fdacb252d1aad324d52c3248af11f2af6044120e5b5973d5d",
    id: "persona4",
    after: "persona3",
    onUnlock: () => cheesecake4(),
  },
  {
    hash: "6b41a4f075caaa57c64c3491ab4c1aec700a4b01c0868616220d73591148b7d2",
    id: "moon",
    keys: ["moon"],
    onUnlock: WORDS["moon"],
  },
  {
    hash: "6707942f6f88bd40f577e6544808e9e47a678453feebc05e6cd98f451ac01bed",
    id: "vault",
    keys: ["vault"],
    onUnlock: WORDS["vault"],
  },
  {
    hash: "c40c589e47aa0c1a7897ccc722e78896416d62b55bdcd4671bd678e9628e2d62",
    id: "arcade",
    keys: ["arcade"],
    onUnlock: WORDS["arcade"],
  },
  {
    hash: "bae50377c94313ad9ebf29958d24f979d7946caacea403f796b56a32685eccc1",
    id: "galaxy",
    keys: ["galaxy"],
    onUnlock: WORDS["galaxy"],
  },
  {
    hash: "6af0b8cbcc81d8ddc5561840593d7ad90303939c8310b39da2677f3319b912db",
    id: "station",
    keys: ["station"],
    onUnlock: WORDS["station"],
  },
  {
    hash: "b0b770bd9a58121feb69decbc4212dfc957503c02323624541dad4f51c8bb2bb",
    id: "lab",
    keys: ["lab"],
    onUnlock: WORDS["lab"],
  },
  {
    hash: "96631ae75f8cffd3780c2e46d2266634d53bb1d3e5fa15e4bfdd82f1f0fef4ce",
    id: "projects",
    keys: ["projects"],
    onUnlock: WORDS["projects"],
  },
  {
    hash: "022a8c287e7ecbfa56f5cdd68b0d9b2861bc8f4a29eceb39518a3ca4fb0eb273",
    id: "cord",
    keys: ["cord"],
    onUnlock: WORDS["cord"],
  },
  {
    hash: "8eee68509dfe00a136cf8fcb18c2f4d3804d10e74297f29108de1dd4db1144d6",
    id: "backstage",
    keys: ["backstage"],
    onUnlock: WORDS["backstage"],
  },
  {
    hash: "9840ef473601b7a62815114374013b664398989f1d1fc4c3103ca30cd46dc386",
    id: "desk",
    keys: ["desk"],
    onUnlock: WORDS["desk"],
  },
  {
    hash: "f11dde7fddef7fa7f804311030347845368fb119b18da8b29fff6eb8647a947a",
    id: "lost",
    keys: ["lost"],
    onUnlock: WORDS["lost"],
  },
  {
    hash: "f49ce720ff33dcde8b2f9895aaed5febb9afcf443a2068673b29f2dc49b9210a",
    id: "inside",
    keys: ["inside"],
    onUnlock: WORDS["inside"],
  },
  {
    hash: "96a1202ad7fcbd51e1f6ff774710ea47267626474e74f14c5c5ae010c0f51f49",
    id: "lighthouse",
    keys: ["lighthouse"],
    onUnlock: WORDS["lighthouse"],
  },
  {
    hash: "db116eeb86540328deaa34854b22b0762ae574a3db240b1498273d2bc03e49ee",
    id: "ringline",
    keys: ["ringline"],
    onUnlock: WORDS["ringline"],
  },
  {
    hash: "e40a97f5054c5769b00a44fbe3a8e0e30582a880e27c5410f3436ca5ed6d9540",
    id: "drive-in",
    keys: ["drive-in"],
    onUnlock: WORDS["drive-in"],
  },
  {
    hash: "b3495931f33f71d0972b26f291309933fcecce4cb685cedf335183f84bbc3046",
    id: "juggle",
    keys: ["juggle"],
    onUnlock: WORDS["juggle"],
  },
  {
    hash: "edff21a225acfe15bf50fdaed62a3c8675327de57b498dde3d4851ff51fce951",
    id: "jugs",
    keys: ["jugs"],
    onUnlock: WORDS["jugs"],
  },
  {
    hash: "606313c17b9c7723a8f5774e7b477ecc8c3297865aab4e2be24baaf4b5448fdd",
    id: "forage",
    keys: ["forage"],
    onUnlock: WORDS["forage"],
  },
  {
    hash: "4b7c98aabddc3e91e1454902f6f380f17e9b920095f170c1cec1a7a844ecbdfe",
    id: "tab",
    keys: ["tab"],
    onUnlock: WORDS["tab"],
  },
  {
    hash: "6720634f2fdcf95bd49f9783a93a6c96dc7092aeeca0902d1b4dfc1e7c7cf506",
    id: "mirror",
    onUnlock: WORDS["mirror"],
  },
  {
    hash: "ef4375e283be3b8ee3e2c6923ce73f58d6751b3d7fcd0781b07d54974a1dc0dc",
    id: "facets",
    onUnlock: WORDS["facets"],
  },
  {
    hash: "0bf83ab9ea62690704b639f8c5a8ec089f42e13e7185951cc61169e62ed35443",
    id: "upside",
    onUnlock: WORDS["upside"],
  },
  {
    hash: "07cad210f3e4e50fd5c2cfa18a16868cc4f982496dae8aeee96463b6f2a7b7f9",
    id: "moons",
    onUnlock: WORDS["moons"],
  },
  {
    hash: "fea36780d4b3444bb2bd3464b8ee8ba2fa1af01da5ffe9a8b81f0a5dc3dbfcc4",
    id: "lines",
    onUnlock: WORDS["lines"],
  },
  {
    hash: "6ff9f2399163bbb954a6891dea7e27b48896c452965ef102b42f301eda943886",
    id: "slow",
    onUnlock: WORDS["slow"],
  },
  {
    hash: "68183d98c8a8bad05109f5167285effeed1c650de40183a676bbace2f7c04726",
    id: "gravity",
    onUnlock: WORDS["gravity"],
  },
  {
    hash: "2ec2f03d266363c77abc7caee158f36473006428eef5b9c483328e63d7cb4952",
    id: "echo",
    onUnlock: WORDS["echo"],
  },
  {
    hash: "26be6f151dff342c7c2b8498e675c9d3ad4797f7bde8629c02ffec27becdf020",
    id: "highlight",
    onUnlock: WORDS["highlight"],
  },
  {
    hash: "8fa4bc12a0ec8813dfe851d728ddb391de4e2eccfc55a66d2df17db988ab2ac3",
    id: "sketch",
    onUnlock: WORDS["sketch"],
  },
  {
    hash: "d85f7996196598c1b2ef68e1eed499f18591c9d703114703ead82980619165e9",
    id: "squircle",
    onUnlock: WORDS["squircle"],
  },
  {
    hash: "1e607354debf888e4413f37aa0a9cd2750efa857eaa49e590ad322020bb563da",
    id: "unstyled",
    onUnlock: WORDS["unstyled"],
  },
  {
    hash: "fb244c557b4dad1fdad1556a19e0765cf33c07707e4b60c968c37e28f57cc4fc",
    id: "spare-key",
    onUnlock: WORDS["spare-key"],
  },
  {
    hash: "a10a59177ea3465dd09b72e334aab04fb769214bef28bf4bbc1ed82f51bcd3f3",
    id: "test-page",
    onUnlock: WORDS["test-page"],
  },
  {
    hash: "ad3506f86996f5032ac41f3cb05bbfbc429a615b18a49601aa8b6a34140d8858",
    id: "steal-moon",
    onUnlock: WORDS["steal-moon"],
  },
  {
    hash: "53ceb2c078a0d5cad1762206977018477937a5efdedab546ca1cdcf17aef42a1",
    id: "choir",
    onUnlock: WORDS["choir"],
  },
  {
    hash: "417c5d36e5047a46fcdc6ee68b19e783624c7897490a0599a8d1e52cec8bafc7",
    id: "commits",
    onUnlock: WORDS["commits"],
  },
  {
    hash: "6234c3723d8fb4bce25af4d9788bc14df71a6781186dabf12856ea6629689841",
    id: "segments",
    onUnlock: WORDS["segments"],
  },
  {
    hash: "d5fd53698482da4df850a73d7c98e5b43c0ed7605470f97966d00b9d4cb63fa2",
    id: "eclipse",
    onUnlock: WORDS["eclipse"],
  },
  {
    hash: "15d99241218ab3a4c7f2eb28c86522eff6508c647a24f4b2ea45aca9ae0c8c2e",
    id: "foreign",
    onUnlock: WORDS["foreign"],
  },
  {
    hash: "d407287032b3f0a4d20200e2ed1b0d808c427a3023f8162ae0b9468f7eb67d51",
    id: "howdy",
    onUnlock: WORDS["howdy"],
  },
  {
    hash: "e8e201a7722943775b8b5985ec27e79150d90fe93390beb524e33ac9658dcae0",
    id: "upside-back",
    onUnlock: WORDS["upside-back"],
  },
  {
    hash: "7efc062ca55dff8d28cf90ac35694ebb190f2223db4263ebb5d50917fe5fc4c7",
    id: "upside-swap",
    onUnlock: WORDS["upside-swap"],
  },
  {
    hash: "abb81ecaabc59bb79a52f2f2fdefb0638bfc8d6aa9f15fbcf5290d1ed5af03cf",
    id: "invert",
    onUnlock: WORDS["invert"],
  },
  {
    hash: "ac0bcf07118dcc754160b4debadb805621fed0dca8d6e79d24cd63be1cbfd5a3",
    id: "gnome",
    onUnlock: WORDS["gnome"],
  },
  {
    hash: "bf542f4479840cee3c4514f4ec04092a8cdbd73f7afe187d9edc554759554dd6",
    id: "cookie-1",
    onUnlock: WORDS["cookie-1"],
  },
  {
    hash: "5eafb040c873eef5f8e9e4a5d45578c809b9a834c8a9c1bc32c30bb0cd467e5c",
    id: "cookie-2",
    after: "cookie-1",
    onUnlock: WORDS["cookie-2"],
  },
  {
    hash: "3783f1f5bdf0a0155dc7d4044a1937565e754c601e46fc578652cfaac5f49cc5",
    id: "cookie-3",
    after: "cookie-2",
    onUnlock: WORDS["cookie-3"],
  },
  {
    hash: "3d65900a2ef4d249dd3c499dc69ab0508e06f827d88e3988184f7e2d4f43a100",
    id: "cookie-4",
    after: "cookie-3",
    onUnlock: WORDS["cookie-4"],
  },
  {
    hash: "f96f76b8e86f461ae1d9079a38928236707a98d04488b37204a6ba81b5601f71",
    id: "cookie-5",
    after: "cookie-4",
    onUnlock: WORDS["cookie-5"],
  },
  {
    hash: "28399c103671945f1e76fd766c877a1568e07a28fb9ba9aa5e1df8b359844422",
    id: "cookie-6",
    after: "cookie-5",
    onUnlock: WORDS["cookie-6"],
  },
  {
    hash: "49dc8a5d0f87dcbd975def6c249a938e84c6d0cf0a6840a9aecd0938b632d24f",
    id: "cookie-7",
    after: "cookie-6",
    onUnlock: WORDS["cookie-7"],
  },
  {
    hash: "fd99e7ddea92a93c3165b8c7514ed63a9ae42d821d2aa5f23f9492c9c68c565b",
    id: "cookie-8",
    after: "cookie-7",
    onUnlock: WORDS["cookie-8"],
  },
  {
    hash: "8cc4a8c9cacdde5e7f6b5275ea9c453dba38395f1875105e0f84a2fae8bdf460",
    id: "cookie-9",
    after: "cookie-8",
    onUnlock: WORDS["cookie-9"],
  },
  {
    hash: "e2d757133e416d5f7e5006be73c50dfef4392b924ba00bd204b6d1f90acf46ec",
    id: "page-1",
    onUnlock: WORDS["page-1"],
  },
  {
    hash: "54f50bb4b63c1ab6e2262039be11d3e3f38249d93ff5775e4f88f4105696e178",
    id: "page-2",
    after: "page-1",
    onUnlock: WORDS["page-2"],
  },
  {
    hash: "03eb79a5dd66fc115eee319db98795fd1e8cb083e772ff8cab4fece2c112d5c4",
    id: "page-3",
    after: "page-2",
    onUnlock: WORDS["page-3"],
  },
  {
    hash: "118d0719e9f53465357b0fda0b7ccfe23ee588707fdc4b866f17e7168e16fbbd",
    id: "page-4",
    after: "page-3",
    onUnlock: WORDS["page-4"],
  },
  {
    hash: "7f0fa837bad04e9d165b02dbb9de7c06487f457e6abe7093a987c327744f0cdc",
    id: "page-5",
    after: "page-4",
    onUnlock: WORDS["page-5"],
  },
  {
    hash: "fbc22b6a31ea321fa299de0519c41867507faaa9ccb9f334df82e2b548e155c8",
    id: "page-6",
    after: "page-5",
    onUnlock: WORDS["page-6"],
  },
  {
    hash: "11914e6bfd1a32d34b89a2949a029799fc482b85d8c24075ccbb70bc652f9359",
    id: "page-7",
    after: "page-6",
    onUnlock: WORDS["page-7"],
  },
  {
    hash: "106f818f1476960111af4f798aab6bb0671c42a643a32c0efdb7aec6efa4bf56",
    id: "my-name-is",
    onUnlock: WORDS["my-name-is"],
  },
  {
    hash: "15316631620977758e87a4516bb2d2485ee7f9c61dd0c236359be2c035b8357c",
    id: "name-1",
    onUnlock: WORDS["name-1"],
  },
  {
    hash: "c32fb2e0e875e2aaf742c61fcfd7128dfc92c4b7b634f60586bc813895b096df",
    id: "name-2",
    onUnlock: WORDS["name-2"],
  },
  {
    hash: "05ebacef11b65a89c6d4a036837119669fb32774e0305f4ac4a01682db53cb5a",
    id: "name-3",
    onUnlock: WORDS["name-3"],
  },
  {
    hash: "42ed92f4edd12c33516fa248a113559caf23435d8e16a620d8e725ba8a80446b",
    id: "name-4",
    onUnlock: WORDS["name-4"],
  },
  {
    hash: "9a3fc3e23b45f96f6b4a671143cc539ac512c018bbc88632e252cfc21973d3a6",
    id: "cast-chad",
    onUnlock: WORDS["cast-chad"],
  },
  {
    hash: "b3dba01166e17f157128c6ef2c51ec65f5f053650cfe8f65eedee4520e6d543a",
    id: "cast-mad",
    onUnlock: WORDS["cast-mad"],
  },
  {
    hash: "2da24ee3bd458b04f9c7d1fefb01a8659b213297dacefcd0f2d18407e56cfbd9",
    id: "cast-glad",
    onUnlock: WORDS["cast-glad"],
  },
  {
    hash: "232d71bc0090ff163b7249dd339e12281a2109e6b97c1df01e1a30326282dcb4",
    id: "cast-grad",
    onUnlock: WORDS["cast-grad"],
  },
  {
    hash: "80d7f9e6861c3d8618f9bb3d76967fb8365c1d134bbdca931dd776bce5303eea",
    id: "cast-plad",
    onUnlock: WORDS["cast-plad"],
  },
  {
    hash: "9de27e5cba74f66f798f139cb6eae50b50bcd5750ff5145a011fd0f5a798a507",
    id: "cast-dad",
    onUnlock: WORDS["cast-dad"],
  },
  {
    hash: "7c4bc562ea4be7d1e09178a29903315dd2adfdc5edd7ef28a4dbff7bcfce40b9",
    id: "cast-sad",
    onUnlock: WORDS["cast-sad"],
  },
  {
    hash: "31263b418021a2486ac4cdc9ffcf4d8dd8ce8d5f67593243786da60ae6ce335e",
    id: "cast-rad",
    onUnlock: WORDS["cast-rad"],
  },
  {
    hash: "e65c92334a86c59720b5a97af1d6b2667dda97c78307dc11ccaafcb16cd472e3",
    id: "cast-quad",
    onUnlock: WORDS["cast-quad"],
  },
  {
    hash: "01f3e158dce39751e6a2b8db70be2c56e6c8d899b2478a72d41165a0053077bc",
    id: "cast-troll",
    onUnlock: WORDS["cast-troll"],
  },
  {
    hash: "dad9aed373df2fa2e79e35e923824ee2d0f576757a2d397ed3a4a2a3a59b3439",
    id: "spectrogram",
    onUnlock: WORDS["spectrogram"],
  },
  {
    hash: "a00d2d8f9d9cd1488ed6c29219a4ea8982abc034172a85a1d8a0884cf80b9d75",
    id: "skein",
    onUnlock: WORDS["skein"],
  },
  {
    hash: "5f6026562fbef21b1886fa0cbc995566572860cbae35e195f77a8a9f6e3976ad",
    id: "speed-clapper",
    gate: () => speedClapperUnlocked(),
    onUnlock: WORDS["speed-clapper"],
  },
  {
    hash: "15b033a6da2231e25dc137018d02da1b97e5581f70d3ef2e5caee00fa76741eb",
    id: "total-reset",
    quiet: true,
    onUnlock: WORDS["total-reset"],
  },
  {
    hash: "f64a6c0b04dc6a4db7bc4288b8f99047475f08feac2eb59107e2454e526abb2d",
    id: "super",
    gate: () => everythingElse(),
    onUnlock: WORDS["super"],
  },
  ...ready(),
];

const UNCOUNTED = new Set(["super", "speed-clapper"]);
export const everythingElse = () => secrets.every((s) => s.quiet || UNCOUNTED.has(s.id) || pocket.found(wordUnlock(s.id)));
