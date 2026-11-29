import type { Meal } from './types'

/** 一週蛋奶素高蛋白菜單（不含五辛），每天約 1,260–1,300 大卡、蛋白質約 95 g */
export interface MenuFood { name: string; unit: string; kcal: number; protein: number; carbs: number; fat: number }
export interface MenuMeal { meal: Meal; dish: string; foods: MenuFood[] }

const F: Record<string, [string, string, number, number, number, number]> = {
  soy400: ['無糖豆漿', '400 ml', 140, 14, 4, 8],
  soy240: ['無糖豆漿', '240 ml', 84, 8, 2.5, 4.5],
  milk: ['低脂鮮奶', '240 ml', 100, 8, 12, 3.5],
  egg: ['水煮蛋', '1 顆', 75, 7, 0.5, 5],
  toast: ['全麥吐司', '1 片', 90, 4, 15, 1.5],
  oat: ['燕麥片', '30 g', 115, 4, 20, 2],
  rice: ['糙米飯', '半碗 100 g', 140, 3, 30, 1],
  tofuHard: ['板豆腐', '150 g', 130, 13, 3, 8],
  tofuSoft: ['嫩豆腐', '150 g', 75, 7, 3, 4],
  dg80: ['滷豆干', '80 g', 140, 15, 4, 7],
  dg40: ['豆干', '40 g', 70, 8, 2, 3.5],
  edam50: ['毛豆仁', '50 g', 63, 7, 4, 2.5],
  edam100: ['毛豆仁', '100 g', 125, 14, 8, 5],
  tempeh: ['天貝', '100 g', 190, 19, 8, 10],
  skin: ['生豆包', '1 片 50 g', 95, 12, 2, 4.5],
  chick: ['鷹嘴豆', '熟 80 g', 128, 7, 21, 2],
  soba: ['蕎麥麵', '乾麵 50 g', 170, 7, 34, 1],
  cheese: ['起司片', '1 片', 60, 4, 1, 4.5],
  yog: ['無糖希臘優格', '150 g', 110, 13, 6, 3],
  veg: ['青菜', '1 份 200 g（1 小匙油）', 80, 3, 7, 5],
  sweet80: ['地瓜', '80 g', 96, 1, 22, 0.2],
  sweet100: ['地瓜', '100 g', 120, 1, 28, 0.2],
  fruit: ['水果', '1 份（約拳頭大）', 60, 1, 15, 0],
  nuts: ['無調味堅果', '10 g', 60, 2, 2, 5],
}
const f = (k: string, name?: string): MenuFood => {
  const [n, unit, kcal, protein, carbs, fat] = F[k]
  return { name: name ?? n, unit, kcal, protein, carbs, fat }
}
const m = (meal: Meal, dish: string, ...foods: MenuFood[]): MenuMeal => ({ meal, dish, foods })

/** 索引 0 = 週一 … 6 = 週日 */
export const WEEK_MENU: MenuMeal[][] = [
  [
    m('breakfast', '豆漿、水煮蛋、全麥吐司', f('soy400'), f('egg'), f('egg'), f('toast')),
    m('lunch', '糙米飯、滷豆干、炒青菜、番茄蛋花湯', f('rice'), f('dg80'), f('veg', '炒青菜'), f('egg', '番茄蛋花湯（蛋 1 顆）')),
    m('snack', '無糖希臘優格', f('yog')),
    m('dinner', '薑燒板豆腐、毛豆仁、燙青菜、地瓜', f('tofuHard', '薑燒板豆腐'), f('edam50'), f('veg', '燙青菜'), f('sweet80')),
  ],
  [
    m('breakfast', '鮮奶燕麥、水煮蛋', f('milk'), f('oat'), f('egg'), f('egg')),
    m('lunch', '糙米飯、醬香煎天貝、青菜、嫩豆腐味噌湯', f('rice'), f('tempeh', '醬香煎天貝'), f('veg'), f('tofuSoft', '嫩豆腐味噌湯')),
    m('snack', '無糖豆漿', f('soy240')),
    m('dinner', '番茄炒蛋燒豆腐、毛豆仁、青菜', f('egg', '番茄炒蛋'), f('tofuHard', '燒板豆腐'), f('veg'), f('edam50')),
  ],
  [
    m('breakfast', '優格燕麥、水煮蛋', f('yog'), f('oat'), f('egg')),
    m('lunch', '蕎麥涼麵、煎豆包、溏心蛋、青菜', f('soba', '蕎麥涼麵'), f('skin', '煎生豆包'), f('egg', '溏心蛋'), f('veg')),
    m('snack', '無糖豆漿、堅果', f('soy240'), f('nuts')),
    m('dinner', '鷹嘴豆咖哩燉豆腐、毛豆仁、青菜', f('chick', '鷹嘴豆咖哩'), f('tofuHard', '咖哩燉板豆腐'), f('edam50'), f('veg')),
  ],
  [
    m('breakfast', '豆漿、起司蛋吐司', f('soy400'), f('toast'), f('cheese'), f('egg', '煎蛋')),
    m('lunch', '糙米飯、毛豆仁炒蛋、青菜', f('rice'), f('edam100', '毛豆仁炒蛋'), f('egg', '炒蛋（蛋 1 顆）'), f('veg')),
    m('snack', '希臘優格、水果', f('yog'), f('fruit')),
    m('dinner', '豆包燒嫩豆腐、毛豆仁、青菜', f('skin', '燒生豆包'), f('tofuSoft', '燒嫩豆腐'), f('edam50'), f('veg')),
  ],
  [
    m('breakfast', '鮮奶、水煮蛋、蒸地瓜', f('milk'), f('egg'), f('egg'), f('sweet100', '蒸地瓜')),
    m('lunch', '糙米飯、滷豆干、青菜、嫩豆腐湯', f('rice'), f('dg80'), f('veg'), f('tofuSoft', '嫩豆腐湯')),
    m('snack', '無糖豆漿、豆干', f('soy240'), f('dg40')),
    m('dinner', '九層塔炒天貝、毛豆仁、青菜', f('tempeh', '九層塔炒天貝'), f('edam50'), f('veg')),
  ],
  [
    m('breakfast', '豆漿燕麥、水煮蛋', f('soy400'), f('oat'), f('egg')),
    m('lunch', '蕎麥麵、板豆腐、蛋、豆干、青菜', f('soba', '蕎麥湯麵'), f('tofuHard'), f('egg'), f('dg40'), f('veg')),
    m('snack', '無糖希臘優格', f('yog')),
    m('dinner', '香煎豆包、毛豆仁、青菜、地瓜', f('skin', '香煎生豆包'), f('edam50'), f('veg'), f('sweet80')),
  ],
  [
    m('breakfast', '豆漿、水煮蛋、全麥吐司', f('soy400'), f('egg'), f('egg'), f('toast')),
    m('lunch', '糙米飯、鷹嘴豆拌豆干丁、青菜', f('rice'), f('chick'), f('dg40', '豆干丁'), f('veg')),
    m('snack', '無糖希臘優格', f('yog')),
    m('dinner', '蛋燒板豆腐、毛豆仁、青菜', f('egg'), f('tofuHard', '蛋燒板豆腐'), f('edam50'), f('veg')),
  ],
]

export const WEEKDAY = ['一', '二', '三', '四', '五', '六', '日']
/** 日期 → 菜單索引（週一 = 0） */
export const menuIndex = (iso: string) => (new Date(iso + 'T00:00:00').getDay() + 6) % 7

export const sumMenu = (foods: MenuFood[]) => foods.reduce((a, x) => ({ kcal: a.kcal + x.kcal, protein: a.protein + x.protein }), { kcal: 0, protein: 0 })

export const MENU_TIPS = [
  '不用五辛的調味：薑、九層塔、香菜、芝麻、醬油、番茄、味噌、白胡椒。市售咖哩塊常含洋蔥大蒜，改用純咖哩粉。',
  '滷豆干、豆包、素料請選標示「全素」或「奶蛋素」的；「植物五辛素」含五辛。',
  '優格選「無糖希臘優格」，一般優格的蛋白質約只有一半。',
  '週日先滷一鍋豆干、煮好毛豆仁和水煮蛋冰起來，平日拿出來組合就好。',
  '搭配每週 2–3 次肌力訓練（深蹲、彈力帶），蛋白質才會用來長肌肉。',
]
export const SHOPPING = '雞蛋約 18 顆、無糖豆漿約 3 L、低脂鮮奶 500 ml、無糖希臘優格約 1 kg、板豆腐 4 盒、嫩豆腐 3 盒、豆干約 300 g、生豆包 3 片、天貝 2 片、冷凍毛豆仁 600 g、鷹嘴豆 1 罐、燕麥片、全麥吐司、蕎麥麵、糙米、地瓜、青菜與水果'
