let point = false;

export const arriveFromPoint = () => {
  point = true;
};

export const takePointArrival = () => {
  const p = point;
  point = false;
  return p;
};
