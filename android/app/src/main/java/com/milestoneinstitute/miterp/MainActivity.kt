package com.milestoneinstitute.miterp

import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.fragment.app.FragmentActivity
import com.milestoneinstitute.miterp.ui.MitErpApp

class MainActivity : FragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as MitErpApplication).container
        setContent {
            MitErpApp(container = container)
        }
    }
}
