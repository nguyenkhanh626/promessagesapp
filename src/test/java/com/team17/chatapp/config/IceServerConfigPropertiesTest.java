package com.team17.chatapp.config;

import com.team17.chatapp.calling.dto.IceServerDto;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class IceServerConfigPropertiesTest {

    @Test
    @DisplayName("toIceServerDtos - Trả về STUN và TURN mặc định đầy đủ")
    void toIceServerDtos_DefaultConfig_ReturnsStunAndTurn() {
        IceServerConfigProperties props = new IceServerConfigProperties();

        List<IceServerDto> servers = props.toIceServerDtos();

        assertEquals(2, servers.size());
        assertEquals(
                List.of("stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:localhost:3478"),
                servers.get(0).getUrls()
        );
        assertNull(servers.get(0).getUsername());
        assertEquals(List.of("turn:localhost:3478"), servers.get(1).getUrls());
        assertEquals("promessages", servers.get(1).getUsername());
        assertEquals("promessages123", servers.get(1).getCredential());
    }

    @Test
    @DisplayName("toIceServerDtos - Hỗ trợ cấu hình LAN IP custom và bỏ qua TURN khi rỗng")
    void toIceServerDtos_CustomLanAndBlankTurn_HandledCorrectly() {
        IceServerConfigProperties props = new IceServerConfigProperties();
        props.setStunUrls(List.of("stun:192.168.1.50:3478"));
        props.setTurnUrl("  turn:192.168.1.50:3478  ");
        props.setTurnUsername("lanuser");
        props.setTurnCredential("lanpass");

        List<IceServerDto> customServers = props.toIceServerDtos();
        assertEquals(2, customServers.size());
        assertEquals(List.of("stun:192.168.1.50:3478"), customServers.get(0).getUrls());
        assertEquals(List.of("turn:192.168.1.50:3478"), customServers.get(1).getUrls());
        assertEquals("lanuser", customServers.get(1).getUsername());
        assertEquals("lanpass", customServers.get(1).getCredential());

        props.setTurnUrl("   ");
        List<IceServerDto> stunOnly = props.toIceServerDtos();
        assertEquals(1, stunOnly.size());
    }
}
