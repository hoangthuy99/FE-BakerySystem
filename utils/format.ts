export const formatCurrency = (value: number): string => {
  return new Intl.NumberFormat("ja-JP").format(value);
};

export const formatNumber = (value: number): string => {
  return new Intl.NumberFormat("ja-JP").format(value);
};
