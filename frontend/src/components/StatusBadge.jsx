import React from 'react';
import { CheckCircle2, XCircle, Clock, AlertTriangle, AlertCircle, Loader2 } from 'lucide-react';
export const StatusBadge = ({ status, size = 'md' }) => {
    const isSm = size === 'sm';
    const sizeClasses = isSm ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';
    const iconSize = isSm ? 'w-3 h-3' : 'w-3.5 h-3.5';
    switch (status) {
        case 'Accepted':
        case 'Passed':
            return (<span className={`inline-flex items-center gap-1.5 font-medium rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 ${sizeClasses}`}>
          <CheckCircle2 className={iconSize}/>
          {status}
        </span>);
        case 'Wrong Answer':
            return (<span className={`inline-flex items-center gap-1.5 font-medium rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 ${sizeClasses}`}>
          <XCircle className={iconSize}/>
          Wrong Answer
        </span>);
        case 'Time Limit Exceeded':
            return (<span className={`inline-flex items-center gap-1.5 font-medium rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 ${sizeClasses}`}>
          <Clock className={iconSize}/>
          Time Limit Exceeded
        </span>);
        case 'Runtime Error':
            return (<span className={`inline-flex items-center gap-1.5 font-medium rounded-full bg-red-500/10 text-red-400 border border-red-500/20 ${sizeClasses}`}>
          <AlertTriangle className={iconSize}/>
          Runtime Error
        </span>);
        case 'Compilation Error':
            return (<span className={`inline-flex items-center gap-1.5 font-medium rounded-full bg-red-500/10 text-red-400 border border-red-500/20 ${sizeClasses}`}>
          <AlertCircle className={iconSize}/>
          Compile Error
        </span>);
        case 'Memory Limit Exceeded':
            return (<span className={`inline-flex items-center gap-1.5 font-medium rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 ${sizeClasses}`}>
          <AlertTriangle className={iconSize}/>
          Memory Limit Exceeded
        </span>);
        case 'Internal Error':
            return (<span className={`inline-flex items-center gap-1.5 font-medium rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20 ${sizeClasses}`}>
          <AlertCircle className={iconSize}/>
          Internal Error
        </span>);
        case 'Running':
        case 'Pending':
            return (<span className={`inline-flex items-center gap-1.5 font-medium rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20 ${sizeClasses}`}>
          <Loader2 className={`${iconSize} animate-spin`}/>
          {status}
        </span>);
        default:
            return (<span className={`inline-flex items-center gap-1.5 font-medium rounded-full bg-slate-500/10 text-slate-400 border border-slate-500/20 ${sizeClasses}`}>
          {status}
        </span>);
    }
};
