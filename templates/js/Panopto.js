let Panopto = {

    base_url: '',

    launch_notice: null,

    // Renamed so the flag left by earlier versions, set before the launch had finished, is no longer trusted
    session_key: 'xpan_panopto_session',

    // Safari and every browser on iOS block third-party cookies, so the hidden LTI launch cannot sign the user in
    blocksThirdPartyCookies: function () {
        let ua = navigator.userAgent,
            is_ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
            is_safari = /^((?!chrome|chromium|crios|fxios|edg|android).)*safari/i.test(ua);

        return is_ios || is_safari;
    },

    // Once Panopto has been opened as first party, its embedded player may ask the browser for storage access
    hasFirstPartySession: function () {
        try {
            return Date.now() - parseInt(localStorage.getItem(Panopto.session_key) || '0', 10) < 8 * 3600 * 1000;
        } catch (e) {
            return false;
        }
    },

    // The new tab stays on about:blank until Panopto answers the LTI launch, however long the sign-in takes.
    // Reading its location throws once Panopto's page is loaded, which is when the session cookie is set.
    waitForLaunch: function (tab, on_launched) {
        let started = Date.now(),
            timer = setInterval(function () {
                let loaded = false;

                if (tab.closed) {
                    clearInterval(timer);
                    return;
                }

                try {
                    loaded = tab.location.href !== 'about:blank';
                } catch (e) {
                    loaded = true;
                }

                if (loaded) {
                    clearInterval(timer);
                    on_launched();
                } else if (Date.now() - started > 120000) {
                    clearInterval(timer);
                }
            }, 250);
    },

    // While the tab is still blank it belongs to ILIAS, so it can tell the user to wait until Panopto answers
    writeLaunchNotice: function (tab) {
        if (!Panopto.launch_notice) {
            return;
        }

        try {
            let doc = tab.document,
                box = doc.createElement('div'),
                title = doc.createElement('p'),
                text = doc.createElement('p'),
                viewport = doc.createElement('meta');

            viewport.name = 'viewport';
            viewport.content = 'width=device-width, initial-scale=1';
            doc.head.appendChild(viewport);
            doc.title = 'Panopto';

            box.style.cssText = 'font-family: -apple-system, system-ui, sans-serif; max-width: 420px; margin: 30vh auto 0; padding: 0 24px; text-align: center; color: #1f1f1f;';
            title.style.cssText = 'font-size: 20px; font-weight: 600; margin: 0 0 12px;';
            text.style.cssText = 'font-size: 16px; line-height: 1.4; margin: 0; color: #4f4f4f;';
            title.textContent = Panopto.launch_notice.title;
            text.textContent = Panopto.launch_notice.text;
            box.appendChild(title);
            box.appendChild(text);
            doc.body.appendChild(box);
        } catch (e) {
        }
    },

    // on_return runs once the Panopto tab has been closed again, so the user does not stay on Panopto
    launchInNewTab: function (on_return) {
        let tab_name = 'xpan_panopto_' + Date.now(),
            tab = window.open('', tab_name);

        if (tab) {
            Panopto.writeLaunchNotice(tab);
        }

        $('#lti_form').attr('target', tab ? tab_name : '_blank').submit();

        if (!tab) {
            return;
        }

        Panopto.waitForLaunch(tab, function () {
            try {
                localStorage.setItem(Panopto.session_key, String(Date.now()));
            } catch (e) {
            }

            setTimeout(function () {
                try {
                    tab.close();
                } catch (e) {
                }

                if (tab.closed) {
                    window.focus();
                    on_return();
                }
            }, 3000);
        });
    },

    playVideo: function (sid, is_playlist, title) {
        if (Panopto.blocksThirdPartyCookies() && !Panopto.hasFirstPartySession()) {
            Panopto.launchInNewTab(function () {
                Panopto.playVideo(sid, is_playlist, title);
            });
            return;
        }

        let $container = $('#panopto-modal-video-container');
        if ($container.length === 0) return;

        let $modal = $container.closest('dialog');
        if ($modal.length === 0) return;

        let modalElement = $modal.get(0);
        // Fix: Pass all three arguments correctly
        il.UI.modal.showModal(
            modalElement,
            {}, // No ajaxRenderUrl provided
            { id: "panopto-video-modal" } // Any unique ID
        );
        let $iframe = '<iframe src="' + Panopto.base_url + '/Panopto/Pages/Embed.aspx?' + (is_playlist ? 'p' : '') + 'id=' + sid + '" style="padding: 0px; border: 1px solid #464646; width: 100%; aspect-ratio: 16/9;" frameborder="0" allowfullscreen allow="autoplay"></iframe>';
        $modal.find('div#panopto-modal-video-container').html($iframe);
        // Keep the dialog centered and the player in 16:9 on narrow screens
        $modal.css({margin: 'auto', width: 'calc(100% - 32px)', 'max-width': '800px'});
        $modal.find('.modal-dialog').css({width: '100%', 'max-width': 'none', margin: 0});
        $modal.find('.modal-title').html(title);
        $('#xoct_waiter_modal').show();

        $modal.on('hidden', function() { // bootstrap 2.3.2
            let video = $('video')[0];
            if(typeof video != 'undefined') {
                video.pause();
            }
            $iframe = $('iframe');
            if (typeof $iframe != 'undefined') {
                $iframe.attr('src', '');
            }
        });

        $modal.on('hidden.bs.modal', function() {  // bootstrap 3
            let video = $('video')[0];
            if(typeof video != 'undefined') {
                video.pause();
            }
            $iframe = $('iframe');
            if (typeof $iframe != 'undefined') {
                $iframe.attr('src', '');
            }
        });

        // The modal is a native <dialog> element, which fires a plain 'close'
        // event (not the bootstrap 'hidden'/'hidden.bs.modal' events above) when
        // closed via the "x" button, ESC key or dialog.close(). Without this the
        // Panopto iframe is never emptied and the video/audio keeps playing.
        $modal.on('close', function() {
            $iframe = $modal.find('iframe');
            if ($iframe.length) {
                $iframe.attr('src', '');
            }
        });
    }

};