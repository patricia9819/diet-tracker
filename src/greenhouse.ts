// 花房：三面牆的背景與每個空盆栽的位置（座標＝花房圖 1536×1024 的像素）
export const GW = 1536, GH = 1024

export interface Pot {
  id: string        // 存進資料裡的編號，不能改
  name: string
  x: number; y: number     // 盆口中心
  rx: number; ry: number   // 盆口內緣的半徑；ry 是 0 表示平視、看不到盆口
  h: number; w: number     // 植物最多可以多高、多寬（不要頂到上面的層板、壓到隔壁）
  b: number                // 盆口以下的盆身有多高（點盆身也算點到）
  n?: number               // 種幾株，沒寫就是 1 株
  at?: number              // 植物往左右偏多少（盆子有一部分被擋住時）
  row?: boolean            // 長條形的淺盆：排成一排
  tray?: boolean           // 圖上本來就有土
  clip?: [number, number][] // 只在這個範圍內看得到（被桌腳、桌面擋住的部分不畫）
}
export type WallId = 'left' | 'front' | 'right'
/** img 是白天的圖，night 是窗外入夜、路燈亮起的圖；lqip／nlqip 是載入前先顯示的極小預覽 */
export interface Wall { id: WallId; label: string; img: string; lqip: string; night: string; nlqip: string; pots: Pot[] }

/** 由左到右排成一整條：左邊那面牆的右端接正面，正面的右端接右邊那面牆 */
export const WALLS: Wall[] = [
  { id: 'left', label: '左邊', img: 'garden/gh-left.webp', lqip: 'data:image/webp;base64,UklGRlgBAABXRUJQVlA4IEwBAAAwCQCdASowACAAPvlqqVAqpiQiurZoAVAfCWMAxguoKwczPqBHL5KOaq7aE6LC4fZjbQSnKb7WR3WZpPcRSqLpPxgWPWprSofk5NPmdUhYLwEAAP7ff6kAHy+Ky7UsxpLZG807hJEQbKNsESUm3P5Yjdv13RaJLXDZZDYNNNk7z9CbcLZ/UNlV6x7TOdLaVFyKGrPiC44o9pc83Z/7I/Z3eA4AuDid+Ksil6JjkeaJTycmwpiWud3BIeaYjbkDNidVhNkL94PriIRY47O6O67Cfm/6ObMVAADZU73iMF2TbrZdHZgiAZMyTo/x/rf56oPi/CQqr7y5pyf+KIiAp8drsU0HT9m1CbQlUX8iY+qOH3pPlakuJT+X9rM2q52W0N0LfggTydxkD0Jw8jLJ3aCtV+dpgc9iZgjziysutmEl+tyFpKOwpwZaXwAAAA==',
    night: 'garden/gh-left-night.webp', nlqip: 'data:image/webp;base64,UklGRpIBAABXRUJQVlA4IIYBAACQBwCdASoqABwAPxF2r1GsJyQiqqwBgCIJQBSUK0cU+/h8nTtNIhj3L4oz8XYPvuRCR5XfTwTnaNrLZ5aO9QRksWVRuyAA+RBzrvuNQd+J6q4YscAZJZiO0bDvwO1JeN5gzSeN2Ld5ScqXVz4CpC4BtVRjCErA47HP63dJS7A38WmqVngIgqPKIEQOmGqVueANrG+g1Nwbc9CJSTOCbMRKQUNGJJi/hI/8fLVDOcneCF65+hVHqoEdRrXZlI98mE/3/B5zDtOd0tCC+zrYKfKZyWJm4jThmpXSGJqKsjnXzjdffcQLuczepBbuiM+Q2xsGQv0gKeNoFcleVzfPIlOZi3GHe0wIgU7KYGVOPNxPeiAEHEFzHeVUdmxPGln0qu1JpvhjyyBoxW0So5HWtNggGS1YI9PNviiKxIK9GMLn8+E8qemr6ddZpeX/pRcqZ5o3kwiYM9o/Z474Toi1HqIs57s8+P34p9NEHFNc4CcSz8oAl7ldex0F2A3bZRZJHnW05d9gAAA=', pots: [
    { id: 'b-basket', name: '藤籃', x: 128, y: 735, rx: 64, ry: 8, h: 200, w: 200, b: 125, n: 3 },
    { id: 'b-terra', name: '陶盆', x: 256, y: 762.5, rx: 51, ry: 8, h: 165, w: 150, b: 102, n: 3 },
    { id: 'b-vase', name: '小圓桌上的花器', x: 441.5, y: 571, rx: 26, ry: 4, h: 140, w: 130, b: 70 },
    { id: 'b-hang', name: '掛籃', x: 1420.5, y: 393, rx: 55, ry: 8, h: 130, w: 160, b: 62, n: 3 },
    { id: 'b-big', name: '浮雕大盆', x: 1392, y: 756.5, rx: 61, ry: 9, h: 200, w: 180, b: 108, n: 3 },
  ] },
  { id: 'front', label: '正面', img: 'garden/gh-front.webp', lqip: 'data:image/webp;base64,UklGRlQBAABXRUJQVlA4IEgBAAAQCACdASowACAAPvlqqVAqpiQitVv8AVAfCUAXYPVTYNx2y4OCdzP+Ag0x5lhbxvjS59+neYOiYHPESOVshy+5SEzky35FubgAAP321761k9AmW+BYbEG8g+MHC1fbXGbbdPYO2yncMjIctWvAuJTqd0SvsYlVcqGcMtcVReuyyHkp81wBFyEn3WiXGL3uB6cmMZGc6T1qj+8bd38A+PzYkG5z+ECsySKJDn/r4ZV4OMiwqkKaqqM4TFfDUlMQfhWzXC8tyhyfpciRnTZA8Zik0gYGMk1m1Os9VJk5OfHGoDjAOk5cjQAhG5rnNDJT4JUoTJzhlm1OYMcrl63G7PmgI+PYnMsTWeSN3iLddzyzk8Oh+1G4WXquzwDtVn+0MVXYqTmSzm7Tlgd1aBVFprjrbf6B02Spgo0S7hfRu76up7Mj/XoH4AAA',
    night: 'garden/gh-front-night.webp', nlqip: 'data:image/webp;base64,UklGRmIBAABXRUJQVlA4IFYBAABQCACdASoqABwAPxF4r1GsJyQiqqwBgCIJZgC4Y77pNNcKqZ464B10h3740bpsrhWgnYDfAOGYjw9cC7Ii1dwwBNqbH8a72UUNpIAA+HVN0SRZQL7LcPpo+IEnD0igDf3qLsh5NjrUFY/JP+jfrXpJTcZWywNiIcoOLCJx3hPK8mczGrY6tfDePeYcPdMLMhMStpMffrrWszUaIW2yukmte1QGy5JMXLwp3qvV5cmJ6DZxPI6PGLiJNkuiDFlqGQH5Cfj/wDXKRX9/Mhucur2ZK601peDRf6n9X8U6cxBMTO46nnmN3ExZjUL37/3xMOF6lBcjvBpYBq+R6dB21j60PiAxIK0oq2pfotLodgdlcV5NK3d9X2MvW+da5DCwDiFZf1404Ccyb6SwM4bLgyz97vuLQQOUsy77BFMw0azpW3ePYazv2dyJZqvURwPY6VSAFMwkSgA=', pots: [
    { id: 'f-hang', name: '掛籃', x: 261, y: 391, rx: 50, ry: 4.5, h: 135, w: 150, b: 55, n: 3 },
    { id: 'f-a1', name: '層架上層第 1 盆', x: 648, y: 367, rx: 27, ry: 0, h: 52, w: 62, b: 38 },
    { id: 'f-a2', name: '層架上層第 2 盆', x: 752, y: 377, rx: 20, ry: 0, h: 52, w: 50, b: 28 },
    { id: 'f-a3', name: '層架上層第 3 盆', x: 804, y: 356, rx: 12, ry: 0, h: 44, w: 36, b: 50 },
    { id: 'f-a4', name: '層架上層第 4 盆', x: 836, y: 338, rx: 18, ry: 0, h: 48, w: 44, b: 66 },
    { id: 'f-a5', name: '層架上層第 5 盆', x: 861, y: 369, rx: 10.5, ry: 0, h: 42, w: 34, b: 36 },
    { id: 'f-a6', name: '層架上層第 6 盆', x: 919.5, y: 362, rx: 28, ry: 0, h: 54, w: 62, b: 43 },
    { id: 'f-b1', name: '層架中層第 1 盆', x: 634, y: 472, rx: 22, ry: 2, h: 62, w: 62, b: 28 },
    { id: 'f-b2', name: '層架中層第 2 盆', x: 710, y: 473, rx: 19, ry: 2, h: 60, w: 56, b: 27 },
    { id: 'f-c1', name: '層架下層第 1 盆', x: 636, y: 571, rx: 25, ry: 3, h: 66, w: 68, b: 40 },
    { id: 'f-c2', name: '層架下層第 2 盆', x: 735, y: 571, rx: 26, ry: 3, h: 66, w: 70, b: 40 },
    { id: 'f-c3', name: '層架下層第 3 盆', x: 826, y: 573, rx: 21, ry: 2.5, h: 64, w: 60, b: 38 },
    { id: 'f-c4', name: '層架下層第 4 盆', x: 908, y: 573, rx: 21, ry: 2.5, h: 64, w: 60, b: 38 },
    { id: 'f-vase', name: '圓桌上的花器', x: 461, y: 614.5, rx: 20, ry: 3, h: 150, w: 130, b: 60 },
    { id: 'f-back', name: '長椅後的大盆', x: 271, y: 641, rx: 42, ry: 5, h: 175, w: 140, b: 70, n: 3 },
    { id: 'f-w1', name: '工作桌上的白盆', x: 1252, y: 555.5, rx: 29, ry: 2.5, h: 150, w: 120, b: 48 },
    { id: 'f-w2', name: '工作桌上的淺盆', x: 1308, y: 594, rx: 34, ry: 2, h: 56, w: 66, b: 14, n: 3, row: true },
    { id: 'f-floor', name: '工作桌旁的陶盆', x: 1187, y: 733.5, rx: 41, ry: 5, h: 140, w: 110, b: 100, at: -10, clip: [[0, 0], [1191, 0], [1191, 621], [1209, 621], [1209, 1024], [0, 1024]] },
    { id: 'f-u1', name: '工作桌下第 1 盆', x: 1275, y: 700, rx: 22, ry: 1.5, h: 58, w: 54, b: 50 },
    { id: 'f-u2', name: '工作桌下第 2 盆', x: 1320, y: 696.5, rx: 20, ry: 2.5, h: 58, w: 52, b: 50 },
    { id: 'f-u3', name: '工作桌下第 3 盆', x: 1347, y: 714.5, rx: 17, ry: 1.5, h: 54, w: 40, b: 50 },
    { id: 'f-big', name: '右邊的大盆', x: 1473, y: 738, rx: 36, ry: 5, h: 170, w: 140, b: 40, n: 3 },
  ] },
  { id: 'right', label: '右邊', img: 'garden/gh-right.webp', lqip: 'data:image/webp;base64,UklGRmABAABXRUJQVlA4IFQBAABwCACdASowACAAPxF2tVGsJyUiqrgMAYAiCWMAs4bwNVO0CtRlgcaHgO2kRjD6CVArz4qj3B1EiIVmxhBjgx4BuqXhbG+b6Mnf/tdAAP7EbtB7TOqbXDLWi0sGk9Vm4aCVMrmcmlE5cL+v9x32o3o5nh8xGokCcdhBX0J+i97oTpbcWW+/uXM615z9HtCk7AJ2Hv7iAj1RnmriFQkIiGbHqE8tAJzz9Dtg8PCxK0xJkGvkRQVlPT/5Hot9XFhs9JGdJdfa1P5EZevgMXxc6QaEc2iCQ58Nellcj7t+mHL0vq1HmCiRFuOIPooIIFibNUCZG4G6qvQs/ZcBfs7VvgpPNqIZTnEF3pLb+726wdxlMuTH20aYu8bzrQG4NMzm02+ZyRCl11SbD06TnA5QVCY0gCklBwApbKq67fLPBSadQ2kQQi6OfMPyz1thbQDDFN9p6QAA',
    night: 'garden/gh-right-night.webp', nlqip: 'data:image/webp;base64,UklGRpoBAABXRUJQVlA4II4BAADwBwCdASoqABwAPxF4s1OsJqQiqqgBgCIJQBYj6KmdttVTWvQyB2sBb7SKkM3WQScVwBJf6/EyjfoGHyBa4p5hKryvH6EKgkAA4dbnxOFx9JS1L+CZL8w0WX5zxuoMu/XjoB+ohzeqwyR4qEtr0ZB1azYbj+XLmfIfsZIcYKjmDhHI6llqCUn0171ePmPYyZ0omp0BZ1CAewLohIfP3wXTbbMuIgbxGPeCvZTsxIHDUSuqIYjiH2Q+DQcrtJbW1uCpBax6QgJPiar4BVZKczH+8suiZpxhnMzZNabDYy4BQODnBFSPvQ6nqJ6Ey4qvdsdyyTRbwdVffeO5vEYMmi47n6FeThkLHSQ0UiaZ6Pe/uyDd37k2Y4buHezgc6KqXO1B3BuBj8sMdeQzVX12JFPYSO79nL2Aj08ebqDpwacZ8yhwev8ins7Eec1rH+QMH4pZiIY5DKB3yBLABRO3ChPJWDvkLXybuMf3DH3C86Q6rRKcNyB4TLhqDLkODQBISxbvScR/+VRGmDkNbm8YAA==', pots: [
    { id: 'p-f1', name: '落地大盆', x: 121.5, y: 757.5, rx: 57, ry: 6.5, h: 200, w: 190, b: 105, n: 3 },
    { id: 'p-f2', name: '落地小盆', x: 216.5, y: 802, rx: 43, ry: 6, h: 150, w: 130, b: 78, n: 3 },
    { id: 'p-urn', name: '高腳盆', x: 342, y: 463, rx: 49, ry: 4, h: 170, w: 160, b: 82, n: 3 },
    { id: 'p-tray', name: '木頭育苗盆', x: 606, y: 514, rx: 60, ry: 4, h: 100, w: 170, b: 30, n: 4, row: true, tray: true },
    { id: 'p-u1', name: '工作桌下第 1 盆', x: 428, y: 664.5, rx: 50, ry: 5, h: 62, w: 120, b: 40, n: 3 },
    { id: 'p-u2', name: '工作桌下第 2 盆', x: 391, y: 718.5, rx: 32, ry: 4, h: 62, w: 76, b: 56 },
    { id: 'p-u3', name: '工作桌下第 3 盆', x: 506, y: 722, rx: 25, ry: 3, h: 60, w: 62, b: 52 },
    { id: 'p-u4', name: '工作桌下第 4 盆', x: 524, y: 689.5, rx: 31, ry: 4, h: 58, w: 66, b: 26 },
    { id: 'p-u5', name: '工作桌下第 5 盆', x: 568, y: 721, rx: 21, ry: 3, h: 58, w: 54, b: 54 },
    { id: 'p-u6', name: '工作桌下第 6 盆', x: 821, y: 712.5, rx: 34, ry: 4, h: 66, w: 84, b: 62 },
    { id: 'p-hang', name: '掛籃', x: 1105, y: 283, rx: 56, ry: 6.5, h: 140, w: 160, b: 58, n: 3 },
    { id: 'p-l1', name: '梯架上層左邊', x: 1088, y: 509, rx: 37, ry: 4, h: 130, w: 108, b: 50 },
    { id: 'p-l2', name: '梯架上層右邊', x: 1196.5, y: 509.5, rx: 33, ry: 3.5, h: 130, w: 104, b: 50 },
    { id: 'p-l3', name: '梯架中層左邊', x: 1081.5, y: 640, rx: 35, ry: 5, h: 88, w: 100, b: 58 },
    { id: 'p-l4', name: '梯架中層右邊', x: 1202, y: 638, rx: 37, ry: 5, h: 88, w: 100, b: 60 },
    { id: 'p-l5', name: '梯架下層左邊', x: 1088, y: 765.5, rx: 36, ry: 5.5, h: 84, w: 100, b: 62 },
    { id: 'p-l6', name: '梯架下層右邊', x: 1209, y: 765.5, rx: 35, ry: 5.5, h: 84, w: 100, b: 62 },
  ] },
]
export const POTS = WALLS.flatMap((w) => w.pots)
export const potOf = (id: string) => POTS.find((p) => p.id === id)
export const wallOf = (id: string) => WALLS.find((w) => w.pots.some((p) => p.id === id))

/** 那面牆上會動的零件（紫藤、燈、掛籃、澆水壺）排成的一張圖，白天晚上共用 */
export const fxOf = (id: WallId) => `garden/gh-${id}-fx.webp`

/** 進花房前先載好的圖：會先看到的那面牆（依時間是白天或夜晚的圖）和它的零件、接縫的柱子、土、蝴蝶、熱氣 */
export const greenhouseAssets = (stars: number, wall = WALLS[1]) => [
  ...(stars < 1 ? [wall.img] : []), ...(stars > 0 ? [wall.night] : []), fxOf(wall.id), 'garden/gh-flyers.webp', 'garden/gh-steam.webp',
  'garden/gh-post-l.webp', 'garden/gh-post-r.webp', 'garden/gh-soil.webp',
]
