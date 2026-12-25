import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * 預設課程順序映射函數（作為後備使用）
 * 當資料庫中沒有用戶定義的映射時，這個函數會提供默認的課程順序
 * 在資料庫中有用戶自定義的映射後，會優先使用資料庫中的順序
 */
