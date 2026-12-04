import React from 'react';
import { Link } from 'react-router-dom';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="p-8 rounded-xl bg-surface-container-lowest border border-outline-variant text-center space-y-3">
      <h1 className="font-display text-2xl font-semibold text-on-surface">Page Not Found</h1>
      <p className="text-sm text-on-surface-variant">The page you requested does not exist.</p>
      <Link
        to="/"
        className="inline-flex items-center px-4 py-2 rounded-lg bg-primary text-on-primary text-sm font-semibold"
      >
        Back to Dashboard
      </Link>
    </div>
  );
};
