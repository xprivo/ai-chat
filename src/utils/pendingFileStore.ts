let pendingDroppedFile: File | null = null;

export const setPendingDroppedFile = (file: File | null) => {
  pendingDroppedFile = file;
};

export const getPendingDroppedFile = () => {
  const file = pendingDroppedFile;
  pendingDroppedFile = null;
  return file;
};