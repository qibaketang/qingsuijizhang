package cn.qingsui.ledger;

import android.app.job.JobParameters;
import android.app.job.JobService;

public final class PeriodicWork extends JobService {
    @Override public boolean onStartJob(JobParameters params){
        Qingsui app=Qingsui.of(this);
        app.worker.execute(()->{
            try{app.check();}finally{app.main.post(()->jobFinished(params,false));}
        });
        return true;
    }
    @Override public boolean onStopJob(JobParameters p){return false;}
}
