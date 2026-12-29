import React from 'react';
export const DifficultyBadge = ({ difficulty }) => {
    switch (difficulty) {
        case 'Easy':
            return (<span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Easy
        </span>);
        case 'Medium':
            return (<span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20">
          Medium
        </span>);
        case 'Hard':
            return (<span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
          Hard
        </span>);
        default:
            return (<span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-500/10 text-slate-400 border border-slate-500/20">
          {difficulty}
        </span>);
    }
};
