const digitSets = ['٠١٢٣٤٥٦٧٨٩', '۰۱۲۳۴۵۶۷۸۹', '०१२३४५६७८९', '０１２３４５６７８９']

export function normalizeDecimalDigits(value: string) {
  return value.replace(/[٠-٩۰-۹०-९０-９]/g, digit => String(digitSets.find(set => set.includes(digit))!.indexOf(digit)))
}
