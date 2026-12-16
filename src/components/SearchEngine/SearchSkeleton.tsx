import React from 'react';

export function SearchSkeleton({ type = 'web' }: { type?: 'web' | 'images' }) {
  if (type === 'images') {
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-4 animate-pulse">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="aspect-square rounded-xl bg-gray-200 dark:bg-gray-700" />
            <div className="flex items-center gap-1.5 px-1">
              <div className="w-3 h-3 rounded-sm bg-gray-200 dark:bg-gray-700 flex-shrink-0" />
              <div className="h-2.5 bg-gray-200 dark:bg-gray-700 rounded w-2/3" />
            </div>
            <div className="h-3 bg-gray-100 dark:bg-gray-800 rounded w-full px-1" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6 pt-4 animate-pulse">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-full bg-gray-200 dark:bg-gray-700 flex-shrink-0" />
            <div className="h-3.5 bg-gray-200 dark:bg-gray-700 rounded-full w-36" />
          </div>
          <div className="h-5 bg-gray-200 dark:bg-gray-700 rounded w-4/5" />
          <div className="space-y-1.5">
            <div className="h-3.5 bg-gray-100 dark:bg-gray-800 rounded w-full" />
            <div className="h-3.5 bg-gray-100 dark:bg-gray-800 rounded w-5/6" />
          </div>
        </div>
      ))}
    </div>
  );
}
