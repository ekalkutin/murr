import type React from 'react';

/** Keeps the splash from index.html on screen while it is mounted. */
export const PageLoader: React.FC = () => {
  return (
    <div role='status' data-splash className='sr-only'>
      Murr
    </div>
  );
};
